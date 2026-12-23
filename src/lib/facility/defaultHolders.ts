// src/lib/facility/defaultHolders.ts
//
// THE DEFAULT RIGHT OF THE IMS ADMINS (owner's decision, 2026-12-22). For a tool marked imsAdminsByDefault in registry.ts (the PAX editor now), every admin and super admin of the Incident Management System holds the right unless the HOD has withdrawn it from him.
// The kit's authorityOf, authoritiesOfAll and authoritySince (the code door) all read it from here, so the editor, the tool list and the one-time code agree. Who is an IMS admin is not copied here:
// I ask ims.employee_role(ticket), the very answer IMS uses at sign-in ('admin' or 'sys_admin'), so a person who leaves the IMS lists loses the right by himself. The only thing kept here is the memory of a WITHDRAWAL (public.facility_default_withdrawn,
// sql 36). The HOD himself is never listed (he always has everything). Without sql 36 (or without the IMS schema) nobody holds the right by default: I never open the editor on doubt, and I ask first whether the pieces exist,
// because a failed query would spoil the whole transaction it runs in.

import { isSuperAdmin } from "@/lib/superAdmin";
import { toIsoInstant } from "dsp-shared/dates";
import { writeAudit } from "./audit";
import type { FacilityKey } from "./registry";
import type { Actor, Authority, QueryFn } from "./types";
const str = (v: unknown): string => (v === null || v === undefined ? "" : String(v));

/** True when the withdrawal table and the IMS role function both exist. */
export async function defaultsReady(q: QueryFn): Promise<boolean> {
  const r = await q(`SELECT to_regclass('public.facility_default_withdrawn') IS NOT NULL AND to_regprocedure('ims.employee_role(text)') IS NOT NULL AS ready`);
  return r[0]?.ready === true;
}

/** Is this person an IMS admin or super admin whose default right has not been withdrawn? (The HOD is decided elsewhere.) */
export async function isDefaultHolder(q: QueryFn, facility: FacilityKey, ticket: string | null | undefined): Promise<boolean> {
  const t = str(ticket).trim();
  if (!t || !(await defaultsReady(q))) return false;
  const r = await q(
    `SELECT 1 WHERE ims.employee_role($1) IN ('admin', 'sys_admin')
        AND NOT EXISTS (SELECT 1 FROM public.facility_default_withdrawn WHERE facility = $2 AND ticket_no = $1 AND restored_at IS NULL)`,
    [t, facility]
  );
  return r.length > 0;
}

/** Everyone who holds the right by default now (not withdrawn, not the HOD), with the name from the IMS list. */
export async function listDefaultHolders(q: QueryFn, facility: FacilityKey): Promise<Array<{ ticket: string; name: string }>> {
  if (!(await defaultsReady(q))) return [];
  const r = await q(
    `SELECT ticket_no, name FROM (SELECT ticket_no, name FROM ims.v_cit_executives UNION SELECT ticket_no, name FROM ims.v_cit_non_executives) a
      WHERE NOT EXISTS (SELECT 1 FROM public.facility_default_withdrawn w WHERE w.facility = $1 AND w.ticket_no = a.ticket_no AND w.restored_at IS NULL)
      ORDER BY name`,
    [facility]
  );
  return r.map((x) => ({ ticket: str(x.ticket_no).trim(), name: str(x.name).trim() })).filter((x) => !isSuperAdmin(x.ticket));
}

export interface WithdrawnView { ticket: string; name: string; withdrawnByName: string; withdrawnAt: string }

/** The people whose default right is withdrawn now, who are still IMS admins or super admins (a person who left the lists is of no interest). */
export async function listWithdrawn(q: QueryFn, facility: FacilityKey): Promise<WithdrawnView[]> {
  if (!(await defaultsReady(q))) return [];
  const r = await q(
    `SELECT w.ticket_no, w.name, w.withdrawn_by_name, w.withdrawn_at FROM public.facility_default_withdrawn w
      WHERE w.facility = $1 AND w.restored_at IS NULL AND ims.employee_role(w.ticket_no) IN ('admin', 'sys_admin') ORDER BY w.name`,
    [facility]
  );
  return r.map((x) => ({ ticket: str(x.ticket_no), name: str(x.name), withdrawnByName: str(x.withdrawn_by_name), withdrawnAt: toIsoInstant(x.withdrawn_at) ?? "" }));
}

/** Withdraws the default right of one person (the caller has already taken the lock and checked that he is the HOD). Returns false when the person has no default right to withdraw. */
export async function withdrawDefault(q: QueryFn, facility: FacilityKey, actor: Actor, role: Authority, ticket: string): Promise<boolean> {
  const t = str(ticket).trim();
  if (isSuperAdmin(t) || !(await isDefaultHolder(q, facility, t))) return false;
  const nameRow = await q(`SELECT name FROM (SELECT ticket_no, name FROM ims.v_cit_executives UNION SELECT ticket_no, name FROM ims.v_cit_non_executives) a WHERE ticket_no = $1 LIMIT 1`, [t]);
  const name = str(nameRow[0]?.name).trim() || t;
  await q(`INSERT INTO public.facility_default_withdrawn (facility, ticket_no, name, withdrawn_by_ticket, withdrawn_by_name) VALUES ($1, $2, $3, $4, $5)`, [facility, t, name, actor.ticket, actor.name]);
  await writeAudit(q, facility, actor, role, "revoke", { targetTicket: t, targetName: name, before: { ticket: t, name }, note: "as an IMS administrator" });
  return true;
}

/** Gives the default right back. Returns false when it was not withdrawn. */
export async function restoreDefault(q: QueryFn, facility: FacilityKey, actor: Actor, role: Authority, ticket: string): Promise<boolean> {
  const t = str(ticket).trim();
  if (!(await defaultsReady(q))) return false;
  const r = await q(
    `UPDATE public.facility_default_withdrawn SET restored_at = now(), restored_by_ticket = $3, restored_by_name = $4 WHERE facility = $1 AND ticket_no = $2 AND restored_at IS NULL RETURNING name`,
    [facility, t, actor.ticket, actor.name]
  );
  if (r.length === 0) return false;
  const name = str(r[0].name);
  await writeAudit(q, facility, actor, role, "grant", { targetTicket: t, targetName: name, after: { ticket: t, name }, note: "given back, as an IMS administrator" });
  return true;
}

/**
 * Since when the person has held the default right, for the one-time code door (src/lib/stepUp/since.ts): 0 when he never had it withdrawn, otherwise the moment it was last given back (a code pass issued before the withdrawal is refused after the give-back);
 * null when he does not hold it now.
 */
export async function defaultSince(q: QueryFn, facility: FacilityKey, ticket: string | null | undefined): Promise<number | null> {
  const t = str(ticket).trim();
  if (!(await isDefaultHolder(q, facility, t))) return null;
  const r = await q(`SELECT max(restored_at) AS since FROM public.facility_default_withdrawn WHERE facility = $1 AND ticket_no = $2`, [facility, t]);
  const v = r[0]?.since;
  if (v === null || v === undefined) return 0;
  const ms = new Date(v as string | number | Date).getTime();
  return Number.isFinite(ms) ? ms : 0;
}
