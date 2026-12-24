// src/lib/imsAccess/admin/store.ts
//
// All database work of the IMS access manager (Modular Facility Kit). The two lists of IMS are the rows of ims.cit_roster (ticket, role, name): an INSERT authorises, a DELETE withdraws, and IMS reads the table
// when a person signs in (the two views ims.v_cit_executives / ims.v_cit_non_executives read it, and ims.employee_role() reads the views). Every change is one transaction under this tool's global write lock,
// with a line in the shared history (public.facility_audit); the history is append only, so who authorised whom, and when, can always be shown.

import type { Actor, AuditRow, DelegateResult, DelegateView, FacilityDb } from "@/lib/facility/types";
import { begin, Forbidden, grantDelegate, listDelegates, revokeDelegate } from "@/lib/facility/authority";
import { recentAuditRows, writeAudit } from "@/lib/facility/audit";
import { isImsRole, isWithdrawReason, type ImsAuthoriseResult, type ImsAccessRowView, type ImsRole, type ImsWithdrawResult } from "./types";

export type ImsAccessDb = FacilityDb;

const FACILITY = "ims_access" as const;
const ANY_TICKET = /^[1-9]\d{5}$/;
const str = (v: unknown): string => (v === null || v === undefined ? "" : String(v));

/** Everyone who may now sign in to IMS as a super admin or an admin (a withdrawn line is not listed, but it is never deleted): super admins first, then by name. */
export async function listImsAccess(db: ImsAccessDb): Promise<ImsAccessRowView[]> {
  const rows = await db.run((q) =>
    q(
      `SELECT r.ticket_no, r.ims_role, r.full_name, u.designation, d.name AS department_name
         FROM ims.cit_roster r
         LEFT JOIN public."user" u ON u."ticketNo" = r.ticket_no
         LEFT JOIN public.departments d ON d.id = u."departmentId"
        WHERE r.withdrawn_at IS NULL
        ORDER BY (r.ims_role = 'sys_admin') DESC, r.full_name`,
    ),
  );
  return rows
    .filter((r) => isImsRole(r.ims_role))
    .map((r): ImsAccessRowView => ({
      ticket: str(r.ticket_no),
      name: str(r.full_name),
      imsRole: r.ims_role as ImsRole,
      designation: str(r.designation).trim(),
      department: str(r.department_name).trim(),
    }));
}

/**
 * Authorises a person for IMS as an admin or a super admin. Anyone with authority over this tool (the HOD, or a delegate) may do it.
 * A person who is on the list already with the SAME role changes nothing; with the OTHER role, the role is changed (and written down as a change).
 * A person whose right was withdrawn earlier is restored: the same roster line is made active again (nothing was ever deleted), and the history says so.
 * He must have an intranet sign-in (a row in public."user"): IMS signs people in with it, so a roster line without one would do nothing.
 */
export async function authoriseImsAccess(db: ImsAccessDb, actor: Actor, target: { ticket: string; imsRole: string }): Promise<ImsAuthoriseResult> {
  const ticket = str(target.ticket).trim();
  if (!ANY_TICKET.test(ticket)) return { status: "invalid", reason: "This is not a ticket number: six digits that do not start with 0." };
  if (!isImsRole(target.imsRole)) return { status: "invalid", reason: "Choose Admin or Super admin." };
  const imsRole: ImsRole = target.imsRole;
  try {
    return await db.run(async (q): Promise<ImsAuthoriseResult> => {
      const by = await begin(q, FACILITY, actor);
      const person = await q(`SELECT name FROM public."user" WHERE "ticketNo" = $1 LIMIT 1`, [ticket]);
      if (person.length === 0) return { status: "invalid", reason: "This employee has no intranet sign-in yet, so IMS cannot sign him or her in." };
      const name = str(person[0].name).replace(/\s+/g, " ").trim().toUpperCase().slice(0, 100);
      if (!name) return { status: "invalid", reason: "The employee's name is missing in the intranet." };
      const current = await q(`SELECT ims_role, withdrawn_at FROM ims.cit_roster WHERE ticket_no = $1`, [ticket]);
      // The Super admin right is the HOD's alone to give, change or take away: it sees the system incidents and everything an Admin sees.
      if (by !== "hod" && (imsRole === "sys_admin" || (current.length > 0 && !current[0].withdrawn_at && str(current[0].ims_role) === "sys_admin"))) return { status: "hod-only" };
      if (current.length > 0 && current[0].withdrawn_at) {
        await q(`UPDATE ims.cit_roster SET ims_role = $2, full_name = $3, withdrawn_at = NULL, withdrawn_by_ticket = NULL, withdrawn_by_name = NULL, withdraw_reason = NULL WHERE ticket_no = $1`, [ticket, imsRole, name]);
        await writeAudit(q, FACILITY, actor, by, "authorise", { targetTicket: ticket, targetName: name, after: { imsRole }, note: "authorised again after a withdrawal" });
        return { status: "ok", change: "restored", name };
      }
      if (current.length === 0) {
        await q(`INSERT INTO ims.cit_roster (ticket_no, ims_role, full_name) VALUES ($1, $2, $3)`, [ticket, imsRole, name]);
        await writeAudit(q, FACILITY, actor, by, "authorise", { targetTicket: ticket, targetName: name, after: { imsRole } });
        return { status: "ok", change: "added", name };
      }
      const was = str(current[0].ims_role);
      if (was === imsRole) return { status: "already", name };
      await q(`UPDATE ims.cit_roster SET ims_role = $2, full_name = $3 WHERE ticket_no = $1`, [ticket, imsRole, name]);
      await writeAudit(q, FACILITY, actor, by, "modify", { targetTicket: ticket, targetName: name, before: { imsRole: was }, after: { imsRole } });
      return { status: "ok", change: "changed", name };
    });
  } catch (e) {
    if (e instanceof Forbidden) return { status: "forbidden" };
    throw e;
  }
}

/**
 * Withdraws a person's IMS authority, for one of four reasons (retired, deceased, transferred, suspended; the reason is required). NOTHING IS DELETED: the roster line stays, marked withdrawn with the time, the person who withdrew it and
 * the reason (IMS still needs the line to show, on the incidents he handled, that he was a call taker), and the two views IMS reads skip it, so the right stops at once. The history keeps who, whom, which role and why.
 * IMS must always keep at least one super admin, so the last one cannot be withdrawn.
 */
export async function withdrawImsAccess(db: ImsAccessDb, actor: Actor, ticketNo: string, reason: string): Promise<ImsWithdrawResult> {
  const ticket = str(ticketNo).trim();
  if (!isWithdrawReason(reason)) return { status: "invalid", reason: "Say why: retired, deceased, transferred to another department, or suspended." };
  try {
    return await db.run(async (q): Promise<ImsWithdrawResult> => {
      const by = await begin(q, FACILITY, actor);
      const row = await q(`SELECT ims_role, full_name, withdrawn_at FROM ims.cit_roster WHERE ticket_no = $1`, [ticket]);
      if (row.length === 0 || row[0].withdrawn_at) return { status: "not-authorised" };
      const imsRole = str(row[0].ims_role);
      if (imsRole === "sys_admin" && by !== "hod") return { status: "hod-only" };
      if (imsRole === "sys_admin") {
        const left = await q(`SELECT count(*)::int AS n FROM ims.cit_roster WHERE ims_role = 'sys_admin' AND withdrawn_at IS NULL AND ticket_no <> $1`, [ticket]);
        if (Number(left[0]?.n ?? 0) < 1) return { status: "last-super-admin" };
      }
      await q(`UPDATE ims.cit_roster SET withdrawn_at = now(), withdrawn_by_ticket = $2, withdrawn_by_name = $3, withdraw_reason = $4 WHERE ticket_no = $1`, [ticket, actor.ticket, actor.name.slice(0, 100), reason]);
      const name = str(row[0].full_name);
      await writeAudit(q, FACILITY, actor, by, "withdraw", { targetTicket: ticket, targetName: name, before: { imsRole }, after: { withdrawn: reason }, note: reason });
      return { status: "ok", name };
    });
  } catch (e) {
    if (e instanceof Forbidden) return { status: "forbidden" };
    throw e;
  }
}

// ---- the people who may use THIS tool (the HOD's delegates), by the shared kit ----
export const listImsAccessDelegates = (db: ImsAccessDb): Promise<DelegateView[]> => listDelegates(db, FACILITY);
export const grantImsAccessDelegate = (db: ImsAccessDb, actor: Actor, target: { ticket: string; name: string; confirmNonExecutive?: boolean }): Promise<DelegateResult> => grantDelegate(db, FACILITY, actor, target);
export const revokeImsAccessDelegate = (db: ImsAccessDb, actor: Actor, ticketNo: string): Promise<DelegateResult> => revokeDelegate(db, FACILITY, actor, ticketNo);

export const imsAccessRecentAudit = (db: ImsAccessDb): Promise<AuditRow[]> => recentAuditRows(db, FACILITY, 50);
