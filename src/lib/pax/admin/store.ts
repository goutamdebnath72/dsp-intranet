// src/lib/pax/admin/store.ts
//
// THE PAX ADMIN OPERATIONS (step 64a; my request, 31 Oct 2026): add, modify, delete a line; authorise and revoke an executive; read the history. Every operation
//   - runs in ONE transaction, under one lock, so two people cannot add the same number at the same moment,
//   - checks the person's authority INSIDE the transaction (the HOD of C&IT by SUPERADMIN_TICKETS, or an executive the HOD has authorised and not revoked),
//   - writes its audit line in the same transaction, so a change cannot be saved without the record of who made it (ticket and name from the sign-in) and the line before and after.
// I reach the database through a tiny interface (PaxDb), so the same code runs against the application's connection and against a scratch database in the tests.
// SECURITY: like pax_directory, the tables here are closed to the public API roles. Only the application's own connection touches them, never the language model's read-only client.

import { toIsoInstant } from "dsp-shared/dates";
import { versionOf } from "@/lib/concurrency/version";
import { Forbidden, authorityOf as sharedAuthorityOf, begin as sharedBegin, grantDelegate as sharedGrant, listDelegates as sharedList, revokeDelegate as sharedRevoke } from "@/lib/facility/authority";
import { listDefaultHolders, listWithdrawn, restoreDefault, withdrawDefault } from "@/lib/facility/defaultHolders";
import { lastChangeOf as sharedLastChange, recentAuditRows, writeAudit } from "@/lib/facility/audit";
import { guardRecord } from "@/lib/facility/guard";
import type { DelegateResult } from "@/lib/facility/types";
import { isSuperAdmin } from "@/lib/superAdmin";
import { loadPaxRows, PORTAL_SOURCE, type QueryFn } from "../store";
import type { PaxRow } from "../matcher";
import { placeName } from "../display";
import { formatDepartmentDisplay } from "@/lib/employees/sailDepartments";
import { acknowledgementCovers, findConflicts, savedLines } from "./conflicts";
import type { Acknowledge, PaxAuditView, PaxConflict, PaxDelegateView, PaxEntryView, PaxLastChange, PaxWithdrawnView } from "./types";
import { composeLabel, validateEntry, type EntryInput, type FieldErrors } from "./validate";

/** Runs the function inside one transaction: it is committed when the function returns and rolled back when it throws. */
export interface PaxDb {
  run<T>(fn: (q: QueryFn) => Promise<T>): Promise<T>;
}

export interface Actor { ticket: string; name: string }
export type Authority = "hod" | "delegate";

const EXECUTIVE = /^4\d{5}$/;

/** Tells who the person is for this purpose: the HOD of C&IT (by ticket, from the environment), an executive the HOD authorised and did not withdraw, or an IMS admin or super admin whose default right the HOD did not withdraw (a "delegate" in the history; src/lib/facility/defaultHolders.ts, my rule 2026-12-22), or nobody. The kit's version, the same for every tool. */
export const authorityOf = (q: QueryFn, ticket: string | null | undefined): Promise<Authority | null> => sharedAuthorityOf(q, "pax", ticket);

/** I take the tool's global write lock first, then confirm the authority; the returned role is the one written in the history. It throws the kit's Forbidden error when there is none. */
const begin = (q: QueryFn, actor: Actor, needHod = false): Promise<Authority> => sharedBegin(q, "pax", actor, needHod);

const snapshot = (l: { department: string; location: string; number: string; label?: string }) => ({ department: l.department, location: l.location, number: l.number, ...(l.label ? { label: l.label } : {}) });

async function audit(
  q: QueryFn, actor: Actor, role: Authority, action: "add" | "modify" | "delete" | "grant" | "revoke",
  paxId: number | null, targetTicket: string | null, before: unknown, after: unknown, note: string | null = null,
): Promise<void> {
  await writeAudit(q, "pax", actor, role, action, { targetId: paxId, targetTicket, before, after, note });
}

/** Lists which answers would let the person go on (none when the number itself clashes). */
export function acknowledgeable(conflicts: PaxConflict[]): Acknowledge[] {
  if (conflicts.some((c) => c.kind === "same-number")) return [];
  const out: Acknowledge[] = [];
  if (conflicts.some((c) => c.kind === "same-place")) out.push("second-number");
  if (conflicts.some((c) => c.kind === "similar-place")) out.push("different");
  return out;
}

export type EntryResult =
  | { status: "ok"; entry: PaxEntryView }
  | { status: "invalid"; errors: FieldErrors }
  | { status: "conflict"; conflicts: PaxConflict[]; acknowledgeable: Acknowledge[] }
  | { status: "unchanged" }
  /** The line is not what the person saw, because somebody changed it first. I write nothing in that case. `current` is the line as it is now, `last` the change recorded last. */
  | { status: "stale"; current: PaxEntryView; last: PaxLastChange | null }
  | { status: "missing" }
  | { status: "forbidden" };

/**
 * THE VERSION of a line, worked out from the RAW row (its label, department, location and number) and signed with the server's secret (src/lib/concurrency/version.ts). I want the same line to carry the same version
 * whatever way it is read (the list, a clash's "edit this line", the answer to a save).
 */
export const versionOfRow = (r: { id?: number; label: string; deptName: string; location: string; number: string }): string => versionOf("pax", [r.id, r.label, r.deptName, r.location, r.number]);
const viewOfRow = (lines: PaxEntryView[], rows: PaxRow[]): PaxEntryView[] => lines.map((l) => { const row = rows.find((r) => r.id === l.id); return row ? { ...l, version: versionOfRow(row) } : l; });
const withVersions = (conflicts: PaxConflict[], rows: PaxRow[]): PaxConflict[] => conflicts.map((c) => ({ ...c, existing: viewOfRow(c.existing, rows) }));

/** I LOCK the line's row BEFORE it is read for a change or a delete. Any writer that does not know the global lock (a SQL script) must then wait until this transaction ends, and the version check sees what that writer did. */
/** Locks one PAX line and reads all the lines, because the clash checks need them. This is the guard's `load`; it gives null when the line is not there. */
function loadLine(q: QueryFn, id: number) {
  return async () => {
    await lockEntry(q, id);
    const rows = await loadPaxRows(q);
    const mine = savedLines(rows).find((l) => l.id === id);
    return mine ? { rows, mine, old: rows.find((r) => r.id === id) as PaxRow } : null;
  };
}

async function lockEntry(q: QueryFn, id: number): Promise<void> {
  await q(`SELECT 1 FROM public.pax_directory WHERE id = $1 FOR UPDATE`, [id]);
}

/** What the editor last recorded for this line (an add or a change): who and when. I keep only the facts here, never a value. */
const lastChangeOf = (q: QueryFn, id: number): Promise<PaxLastChange | null> => sharedLastChange(q, "pax", id);

const isUniqueViolation = (e: unknown) => (e as { code?: string })?.code === "23505";

/**
 * THE DEPARTMENTS TO CHOOSE FROM (my rule, 23 Nov 2026): the department of a PAX line is CHOSEN from the plant's departments (public.sail_department, the register the employee directory uses: about three hundred names), never typed.
 * The list is every distinct department name as the rest of the app shows it (formatDepartmentDisplay), A to Z. The server holds the rule, so a typed or altered name is refused; the form is only a convenience. A name that
 * differs from a listed one only in capitals or spaces takes the listed spelling. A line saved before this rule keeps its own department when only its number is changed, so the department is left as it is.
 */
export const DEPARTMENT_CHOICE = "Choose the department from the list.";
export function departmentsOf(names: Array<string | null | undefined>): string[] {
  const seen = new Map<string, string>();
  for (const n of names) {
    const d = (formatDepartmentDisplay(String(n ?? "")) ?? "").trim();
    if (d && !seen.has(d.toLowerCase())) seen.set(d.toLowerCase(), d);
  }
  return Array.from(seen.values()).sort((a, b) => a.localeCompare(b, "en", { numeric: true, sensitivity: "base" }));
}
/** Gives the listed spelling of a department, or null when it is not one of them. */
export function pickDepartment(list: string[], typed: string): string | null {
  const t = String(typed ?? "").normalize("NFKC").replace(/\s+/g, " ").trim().toLowerCase();
  return t ? list.find((d) => d.toLowerCase() === t) ?? null : null;
}
async function loadDepartmentNames(q: QueryFn): Promise<string[]> {
  const rows = await q(`SELECT name FROM public.sail_department`);
  return departmentsOf(rows.map((r) => (r as { name?: string }).name));
}
export async function listDepartments(db: PaxDb): Promise<string[]> {
  return db.run((q) => loadDepartmentNames(q));
}

/** Returns every saved line in the table's own words (department, location, number), in the order of the table. */
export async function listEntries(db: PaxDb, search = ""): Promise<PaxEntryView[]> {
  const rows = await db.run((q) => loadPaxRows(q));
  const lines = viewOfRow(savedLines(rows).map(({ id, department, location, number }) => ({ id, department, location, number })), rows);
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  const hit = (l: PaxEntryView) => words.every((w) => `${l.department} ${l.location} ${l.number}`.toLowerCase().includes(w));
  return lines.filter(hit).sort((a, b) => a.department.localeCompare(b.department, "en", { numeric: true, sensitivity: "base" }) || a.location.localeCompare(b.location, "en", { numeric: true, sensitivity: "base" }) || a.number.localeCompare(b.number));
}

export async function addEntry(db: PaxDb, actor: Actor, raw: Partial<Record<keyof EntryInput, unknown>>, acks: Acknowledge[] = []): Promise<EntryResult> {
  const v = validateEntry(raw);
  if (!v.ok) return { status: "invalid", errors: v.errors };
  try {
    return await db.run(async (q): Promise<EntryResult> => {
      const role = await begin(q, actor);
      const rows = await loadPaxRows(q);
      const dept = pickDepartment(await loadDepartmentNames(q), v.value.department);
      if (!dept) return { status: "invalid", errors: { department: DEPARTMENT_CHOICE } };
      v.value.department = dept;
      const conflicts = findConflicts(rows, v.value);
      if (!acknowledgementCovers(conflicts, acks)) return { status: "conflict", conflicts: withVersions(conflicts, rows), acknowledgeable: acknowledgeable(conflicts) };
      const label = composeLabel(v.value.department, v.value.location);
      const ins = await q(
        // I store an empty location and no note as a true empty (NULL), because the live table REFUSES an empty text there (pax_directory_location_check, seen in my log of 31 Oct 2026).
        `INSERT INTO public.pax_directory (dept_name, location, "number", label, note, source) VALUES ($1, NULLIF($2, ''), $3, $4, NULL, $5) RETURNING id`,
        [v.value.department, v.value.location, v.value.number, label, PORTAL_SOURCE],
      );
      const id = Number(ins[0].id);
      await audit(q, actor, role, "add", id, null, null, snapshot({ ...v.value, label }));
      return { status: "ok", entry: { id, department: v.value.department, location: v.value.location, number: v.value.number, version: versionOfRow({ id, label, deptName: v.value.department, location: v.value.location, number: v.value.number }) } };
    });
  } catch (e) {
    if (e instanceof Forbidden) return { status: "forbidden" };
    if (isUniqueViolation(e)) return { status: "conflict", conflicts: [], acknowledgeable: [] }; // the table's own rule (label and number) caught a duplicate that my check could not see
    throw e;
  }
}

export async function modifyEntry(db: PaxDb, actor: Actor, id: number, raw: Partial<Record<keyof EntryInput, unknown>>, acks: Acknowledge[] = [], version?: string): Promise<EntryResult> {
  const v = validateEntry(raw);
  if (!v.ok) return { status: "invalid", errors: v.errors };
  try {
    return await db.run(async (q): Promise<EntryResult> => {
      const role = await begin(q, actor);
      // THE GUARD AGAINST A LOST UPDATE (the kit's, src/lib/facility/guard.ts): the save is for the line AS THE PERSON SAW IT. If it is not that any more, I write nothing and tell him what it is now and who changed it.
      const g = await guardRecord(q, "pax", id, { sent: version, load: loadLine(q, id), version: (r) => versionOfRow(r.old), current: (r) => ({ id, department: r.mine.department, location: r.mine.location, number: r.mine.number, version: versionOfRow(r.old) }) });
      if (g.status !== "fresh") return g;
      const { rows, mine, old } = g.row;
      // The line's own department may stay as it is (a line saved before the rule); any other department must be one of the list.
      const dept = v.value.department === mine.department ? mine.department : pickDepartment(await loadDepartmentNames(q), v.value.department);
      if (!dept) return { status: "invalid", errors: { department: DEPARTMENT_CHOICE } };
      v.value.department = dept;
      if (mine.department === v.value.department && mine.location === v.value.location && mine.number === v.value.number) return { status: "unchanged" };
      const conflicts = findConflicts(rows, v.value, { ignoreId: id, keepsNumber: mine.number === v.value.number });
      if (!acknowledgementCovers(conflicts, acks)) return { status: "conflict", conflicts: withVersions(conflicts, rows), acknowledgeable: acknowledgeable(conflicts) };
      const label = composeLabel(v.value.department, v.value.location);
      await q(
        `UPDATE public.pax_directory SET dept_name = $1, location = NULLIF($2, ''), "number" = $3, label = $4, source = $5, updated_at = now() WHERE id = $6`,
        [v.value.department, v.value.location, v.value.number, label, PORTAL_SOURCE, id],
      );
      await audit(q, actor, role, "modify", id, null, snapshot({ department: mine.department, location: mine.location, number: mine.number, label: old.label }), snapshot({ ...v.value, label }));
      return { status: "ok", entry: { id, department: v.value.department, location: v.value.location, number: v.value.number, version: versionOfRow({ id, label, deptName: v.value.department, location: v.value.location, number: v.value.number }) } };
    });
  } catch (e) {
    if (e instanceof Forbidden) return { status: "forbidden" };
    if (isUniqueViolation(e)) return { status: "conflict", conflicts: [], acknowledgeable: [] };
    throw e;
  }
}

/** Deletes a line as the person SAW it (`version`), and only when he typed its number (`confirmNumber`). The card never prints it and pasting is switched off, so he has to know it. */
export async function deleteEntry(db: PaxDb, actor: Actor, id: number, opts: { confirmNumber: string; version?: string }): Promise<EntryResult> {
  try {
    return await db.run(async (q): Promise<EntryResult> => {
      const role = await begin(q, actor);
      // A line is deleted AS THE PERSON SAW IT (the kit's guard). If it has been changed since, I delete nothing and he looks again.
      const g = await guardRecord(q, "pax", id, { sent: opts.version, load: loadLine(q, id), version: (r) => versionOfRow(r.old), current: (r) => ({ id, department: r.mine.department, location: r.mine.location, number: r.mine.number, version: versionOfRow(r.old) }) });
      if (g.status !== "fresh") return g;
      const { mine, old } = g.row;
      if (String(opts.confirmNumber ?? "").trim() !== String(mine.number)) return { status: "invalid", errors: { number: "The PAX number typed does not match this line." } };
      await q(`DELETE FROM public.pax_directory WHERE id = $1`, [id]);
      await audit(q, actor, role, "delete", id, null, snapshot({ department: mine.department, location: mine.location, number: mine.number, label: old.label }), null);
      return { status: "ok", entry: { id, department: mine.department, location: mine.location, number: mine.number } };
    });
  } catch (e) {
    if (e instanceof Forbidden) return { status: "forbidden" };
    throw e;
  }
}

// ---- delegation: only the HOD of C&IT authorises and revokes ----

export type { DelegateResult };

/** The executives the HOD authorised by hand, the authorising and the by-hand withdrawing come from the kit (src/lib/facility/authority.ts). I want the same code, rules and words for every tool. */
export const listDelegates = (db: PaxDb): Promise<PaxDelegateView[]> => sharedList(db, "pax");
export const grantDelegate = (db: PaxDb, actor: Actor, target: { ticket: string; name: string; confirmNonExecutive?: boolean }): Promise<DelegateResult> => sharedGrant(db, "pax", actor, target);

/**
 * EVERYONE WHO MAY CHANGE THE DIRECTORY NOW, for the HOD's list: the executives he authorised and the IMS admins and super admins who hold the right by default, one line per person (a person who is both is shown once, "both"), and the people whose default right he withdrew.
 */
export async function listHolders(db: PaxDb): Promise<{ delegates: PaxDelegateView[]; withdrawn: PaxWithdrawnView[] }> {
  const authorised = await sharedList(db, "pax");
  const { defaults, withdrawn } = await db.run(async (q) => ({ defaults: await listDefaultHolders(q, "pax"), withdrawn: await listWithdrawn(q, "pax") }));
  const byTicket = new Map<string, PaxDelegateView>(authorised.map((d) => [d.ticket, { ...d, source: "authorised" as const }]));
  for (const d of defaults) {
    const had = byTicket.get(d.ticket);
    if (had) byTicket.set(d.ticket, { ...had, source: "both" });
    else byTicket.set(d.ticket, { ticket: d.ticket, name: d.name, grantedByName: "", grantedByTicket: "", grantedAt: "", nonExecutive: !EXECUTIVE.test(d.ticket), source: "ims" });
  }
  const delegates = [...byTicket.values()].sort((a, b) => a.name.localeCompare(b.name));
  return { delegates, withdrawn };
}

/** Only the HOD withdraws. Both kinds of right go in one step: the authorisation by hand and the default right of an IMS admin. "not-delegate" when the person holds neither. */
export async function revokeDelegate(db: PaxDb, actor: Actor, ticketNo: string): Promise<DelegateResult> {
  const ticket = String(ticketNo ?? "").trim();
  const byHand = await sharedRevoke(db, "pax", actor, ticket);
  if (byHand.status === "forbidden") return byHand;
  try {
    const byDefault = await db.run(async (q) => {
      const role = await begin(q, actor, true);
      return withdrawDefault(q, "pax", actor, role, ticket);
    });
    return byHand.status === "ok" || byDefault ? { status: "ok" } : { status: "not-delegate" };
  } catch (e) {
    if (e instanceof Forbidden) return { status: "forbidden" };
    throw e;
  }
}

/** Only the HOD gives a default right back. */
export async function restoreDelegate(db: PaxDb, actor: Actor, ticketNo: string): Promise<DelegateResult> {
  const ticket = String(ticketNo ?? "").trim();
  try {
    return await db.run(async (q): Promise<DelegateResult> => {
      const role = await begin(q, actor, true);
      return (await restoreDefault(q, "pax", actor, role, ticket)) ? { status: "ok" } : { status: "not-delegate" };
    });
  } catch (e) {
    if (e instanceof Forbidden) return { status: "forbidden" };
    throw e;
  }
}

// ---- the history ----

const line = (j: unknown): string => {
  const o = (j ?? null) as { department?: string; location?: string; number?: string } | null;
  return o && o.department ? `${placeName({ department: o.department, location: o.location ?? "" })} (${o.number})` : "";
};

export async function recentAudit(db: PaxDb, limit = 50): Promise<PaxAuditView[]> {
  const lines = await recentAuditRows(db, "pax", limit);
  return lines.map((x) => {
    const action = x.action as PaxAuditView["action"];
    const before = x.before, after = x.after as { name?: string; ticket?: string } | null;
    const shown = (action === "delete" ? before : action === "add" || action === "modify" ? after : null) as { department?: string; location?: string; number?: string } | null;
    const who = action === "grant" ? after : action === "revoke" ? (before as { name?: string; ticket?: string } | null) : null;
    const detail = action === "modify" ? line(before) : who ? `${who.name ?? ""} (${x.targetTicket})${x.note ? ` · ${x.note}` : ""}` : "";
    const summary =
      action === "add" ? `Added ${line(after)}`
      : action === "modify" ? `Changed ${line(before)} to ${line(after)}`
      : action === "delete" ? `Deleted ${line(before)}`
      : action === "grant" ? `Authorised ${after?.name ?? ""} (${x.targetTicket})${x.note ? ` (${x.note})` : ""}`
      : `Withdrew the authority of ${(before as { name?: string } | null)?.name ?? ""} (${x.targetTicket})${x.note ? ` (${x.note})` : ""}`;
    return {
      at: x.at, actorName: x.actorName, actorTicket: x.actorTicket, actorRole: x.actorRole, actorDesignation: "",
      action, department: shown?.department ?? "", location: shown?.location ?? "", number: shown?.number ?? "", detail, summary,
    };
  });
}
