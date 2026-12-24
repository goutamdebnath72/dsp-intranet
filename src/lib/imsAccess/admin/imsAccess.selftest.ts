// src/lib/imsAccess/admin/imsAccess.selftest.ts
// Run with: npx tsx src/lib/imsAccess/admin/imsAccess.selftest.ts
// The IMS access manager: how a typed line is read, who may do what, what each change does to the roster, and what is written in the history. The database is a small in-memory stand-in
// that answers exactly the statements of the tool (no network, no real tables).

import { HOD_CIT_TICKET } from "@/lib/constants";
import { detectImsAccessAdminIntent } from "./intent";
import { answerImsAccessAdmin } from "./omnibar";
import { handleImsAccessAdmin, type ApiContext } from "./api";
import { authoriseImsAccess, withdrawImsAccess } from "./store";
import type { Actor, FacilityDb, QueryFn } from "@/lib/facility/types";

let pass = 0, fail = 0;
const ok = (name: string, c: unknown, d = "") => { if (c) pass++; else { fail++; console.log("FAIL", name, d); } };

// ---- the stand-in database ----
interface World { roster: Map<string, { role: string; name: string; withdrawn?: string }>; users: Map<string, string>; delegates: Set<string>; marks: Array<{ ticket: string; by: string; reason: string }>; audit: Array<{ action: string; ticket: string; before: unknown; after: unknown; actor: string; role: string }> }
function world(): World {
  return {
    roster: new Map([["498880", { role: "sys_admin", name: "RAKESH OJHA" }], ["340090", { role: "admin", name: "BIPLAB SIKDAR" }]]),
    users: new Map([["498880", "Rakesh Ojha"], ["340090", "Biplab Sikdar"], ["412345", "  new   person "], ["556677", "Another Person"]]),
    delegates: new Set(["499119"]),
    marks: [],
    audit: [],
  };
}
const assertActiveOnly = (s: string) => { if (!/withdrawn_at IS NULL/.test(s)) throw new Error("a list or a count must read active lines only: " + s.slice(0, 90)); };
function dbOf(w: World): FacilityDb {
  const q: QueryFn = async (sql, p = []) => {
    const s = sql.replace(/\s+/g, " ").trim();
    if (s.startsWith("SELECT pg_advisory_xact_lock")) return [];
    if (s.startsWith("SELECT 1 FROM public.facility_delegate")) return w.delegates.has(String(p[1])) ? [{ "?column?": 1 }] : [];
    if (s.startsWith('SELECT name FROM public."user"')) { const n = w.users.get(String(p[0])); return n ? [{ name: n }] : []; }
    if (s.startsWith("SELECT ims_role, withdrawn_at FROM ims.cit_roster")) { const r = w.roster.get(String(p[0])); return r ? [{ ims_role: r.role, withdrawn_at: r.withdrawn ? "x" : null }] : []; }
    if (s.startsWith("SELECT ims_role, full_name, withdrawn_at FROM ims.cit_roster")) { const r = w.roster.get(String(p[0])); return r ? [{ ims_role: r.role, full_name: r.name, withdrawn_at: r.withdrawn ? "x" : null }] : []; }
    if (s.startsWith("SELECT count(*)::int AS n FROM ims.cit_roster")) { assertActiveOnly(s); return [{ n: [...w.roster].filter(([t, r]) => r.role === "sys_admin" && !r.withdrawn && t !== String(p[0])).length }]; }
    if (s.startsWith("INSERT INTO ims.cit_roster")) { w.roster.set(String(p[0]), { role: String(p[1]), name: String(p[2]) }); return []; }
    if (s.startsWith("UPDATE ims.cit_roster SET ims_role")) { w.roster.set(String(p[0]), { role: String(p[1]), name: String(p[2]), ...(s.includes("withdrawn_at = NULL") ? {} : { withdrawn: w.roster.get(String(p[0]))?.withdrawn }) }); return []; }
    if (s.startsWith("UPDATE ims.cit_roster SET withdrawn_at")) { const r = w.roster.get(String(p[0]))!; r.withdrawn = String(p[3]); w.marks.push({ ticket: String(p[0]), by: String(p[1]), reason: String(p[3]) }); return []; }
    if (s.startsWith("DELETE")) throw new Error("NOTHING MAY BE DELETED: " + s);
    if (s.startsWith("INSERT INTO public.facility_audit")) { w.audit.push({ actor: String(p[1]), role: String(p[3]), action: String(p[4]), ticket: String(p[6]), before: p[8] ? JSON.parse(String(p[8])) : null, after: p[9] ? JSON.parse(String(p[9])) : null }); return []; }
    if (s.startsWith("SELECT r.ticket_no, r.ims_role")) { assertActiveOnly(s); return [...w.roster].filter(([, r]) => !r.withdrawn).map(([t, r]) => ({ ticket_no: t, ims_role: r.role, full_name: r.name, designation: "", department_name: "" })); }
    throw new Error("the stand-in does not know: " + s.slice(0, 90));
  };
  return { run: (fn) => fn(q) };
}
const open = { otpRequired: false, otpOk: true, checkPassword: async () => ({ ok: true }) };
const HOD: Actor = { ticket: HOD_CIT_TICKET, name: "The HOD" };
const DELEGATE: Actor = { ticket: "499119", name: "A Delegate" };
const STRANGER: Actor = { ticket: "490001", name: "A Stranger" };

async function main() {
  // ---- the typed line ----
  const yes = ["ims access management", "ims access", "IMS admin", "ims admins", "ims super admin", "authorise ims admin", "authorize admin for ims", "withdraw ims super admin", "unauthorise ims admin", "un-authorize ims admin", "ims access history", "delegate ims access", "manage ims admins", "revoke ims admin access"];
  const no = ["", "ims", "how do i sign in to ims", "what is ims", "ims sign-in", "who is the ims admin", "can i get ims access", "my ims password", "management", "admin", "access log", "pax directory management", "ims incident status", "where is the ims office"];
  ok("lines that ask for the IMS access manager are read", yes.every((q) => detectImsAccessAdminIntent(q) !== null), JSON.stringify(yes.filter((q) => !detectImsAccessAdminIntent(q))));
  ok("questions and everything else are left to the ordinary search", no.every((q) => detectImsAccessAdminIntent(q) === null), JSON.stringify(no.filter((q) => detectImsAccessAdminIntent(q))));
  const op = (q: string) => detectImsAccessAdminIntent(q)?.op;
  ok("the words choose the tab: authorise (the default), withdraw, delegate, history", op("ims access management") === "authorise" && op("withdraw ims admin") === "withdraw" && op("unauthorise ims super admin") === "withdraw" && op("un-authorize ims admin") === "withdraw" && op("delegate ims access") === "delegate" && op("ims access history") === "history");
  ok("a super admin or an admin named in the line is remembered as the role", detectImsAccessAdminIntent("authorise ims super admin")?.prefill?.imsRole === "sys_admin" && detectImsAccessAdminIntent("authorise ims admin")?.prefill?.imsRole === "admin" && detectImsAccessAdminIntent("ims access management")?.prefill === undefined);

  // ---- the omnibar answer ----
  const asked: string[] = [];
  const deps = (held: "hod" | "delegate" | null) => ({ authority: async (t: string) => { asked.push(t); return held; }, nameOf: async () => "Some One" });
  const unrelated = await answerImsAccessAdmin("leave policy", "412345", deps("hod"));
  ok("an ordinary sentence is none of its business and nobody is asked who the person is", unrelated === null && asked.length === 0);
  const out = await answerImsAccessAdmin("ims access management", null, deps("hod")) as { signInNeeded?: boolean } | null;
  ok("signed out: the sign-in card, and the database is not asked", out?.signInNeeded === true && asked.length === 0);
  const denied = await answerImsAccessAdmin("ims access management", "412345", deps(null)) as { imsAccessAdmin?: unknown; answer?: string } | null;
  ok("signed in without authority: one plain refusal, no panel", !!denied && denied.imsAccessAdmin === undefined && /Only the HOD/.test(String(denied.answer)));
  const hodOpen = await answerImsAccessAdmin("authorise ims super admin", HOD_CIT_TICKET, deps("hod")) as { imsAccessAdmin?: { role: string; op: string; name?: string; prefill?: { imsRole?: string } } } | null;
  ok("the HOD gets the panel, with the role of the line and his name", hodOpen?.imsAccessAdmin?.role === "hod" && hodOpen.imsAccessAdmin.op === "authorise" && hodOpen.imsAccessAdmin.name === "Some One" && hodOpen.imsAccessAdmin.prefill?.imsRole === "sys_admin");
  const delOpen = await answerImsAccessAdmin("ims access management", "499119", deps("delegate")) as { imsAccessAdmin?: { role: string } } | null;
  ok("a delegate gets the panel as a delegate", delOpen?.imsAccessAdmin?.role === "delegate");
  const delTab = await answerImsAccessAdmin("delegate ims access", "499119", deps("delegate")) as { imsAccessAdmin?: unknown; answer?: string } | null;
  ok("a delegate is refused the page that decides who may use the tool", !!delTab && delTab.imsAccessAdmin === undefined && /Only the HOD/.test(String(delTab.answer)));

  // ---- authorise ----
  let w = world();
  let r = await authoriseImsAccess(dbOf(w), DELEGATE, { ticket: "412345", imsRole: "admin" });
  ok("authorising adds one roster line, with the intranet's name in capitals and single spaces", r.status === "ok" && r.change === "added" && w.roster.get("412345")?.role === "admin" && w.roster.get("412345")?.name === "NEW PERSON", JSON.stringify([r, w.roster.get("412345")]));
  ok("one history line: authorise, who, whom, the role after", w.audit.length === 1 && w.audit[0].action === "authorise" && w.audit[0].actor === "499119" && w.audit[0].role === "delegate" && w.audit[0].ticket === "412345" && JSON.stringify(w.audit[0].after) === '{"imsRole":"admin"}');
  r = await authoriseImsAccess(dbOf(w), HOD, { ticket: "412345", imsRole: "admin" });
  ok("the same role again changes nothing and writes nothing", r.status === "already" && w.audit.length === 1);
  r = await authoriseImsAccess(dbOf(w), HOD, { ticket: "412345", imsRole: "sys_admin" });
  ok("the other role changes the role, and the history says from what to what", r.status === "ok" && r.change === "changed" && w.roster.get("412345")?.role === "sys_admin" && w.audit[1].action === "modify" && JSON.stringify(w.audit[1].before) === '{"imsRole":"admin"}' && JSON.stringify(w.audit[1].after) === '{"imsRole":"sys_admin"}' && w.audit[1].role === "hod");
  w = world();
  r = await authoriseImsAccess(dbOf(w), STRANGER, { ticket: "412345", imsRole: "admin" });
  ok("a person with no authority over the tool cannot authorise (nothing written)", r.status === "forbidden" && !w.roster.has("412345") && w.audit.length === 0);
  r = await authoriseImsAccess(dbOf(w), HOD, { ticket: "999999", imsRole: "admin" });
  ok("a ticket with no intranet sign-in is refused in words (IMS could not sign him in)", r.status === "invalid" && /no intranet sign-in/.test(r.reason) && !w.roster.has("999999") && w.audit.length === 0);
  ok("a bad ticket and a bad role are refused", (await authoriseImsAccess(dbOf(w), HOD, { ticket: "12345", imsRole: "admin" })).status === "invalid" && (await authoriseImsAccess(dbOf(w), HOD, { ticket: "412345", imsRole: "telecom_user" })).status === "invalid" && (await authoriseImsAccess(dbOf(w), HOD, { ticket: "412345", imsRole: "" })).status === "invalid" && w.audit.length === 0);

  // ---- withdraw ----
  w = world();
  let x = await withdrawImsAccess(dbOf(w), DELEGATE, "340090", "transferred");
  ok("withdrawing MARKS the roster line (who, why) and deletes nothing: the line is still there", x.status === "ok" && w.roster.has("340090") && w.roster.get("340090")?.withdrawn === "transferred" && w.marks.length === 1 && w.marks[0].by === "499119" && w.marks[0].reason === "transferred");
  ok("one history line: withdraw, whom, the role it was, and the reason", w.audit.length === 1 && w.audit[0].action === "withdraw" && JSON.stringify(w.audit[0].before) === '{"imsRole":"admin"}' && JSON.stringify(w.audit[0].after) === '{"withdrawn":"transferred"}' && w.audit[0].ticket === "340090");
  ok("a withdrawn person is not in the list any more", ((await handleImsAccessAdmin({ op: "list" }, { ...open, actor: HOD, db: dbOf(w), findByName: async () => [], findByTicket: async () => [] })).body.people as Array<{ ticket: string }>).every((p) => p.ticket !== "340090"));
  x = await withdrawImsAccess(dbOf(w), HOD, "340090", "retired");
  ok("a person already withdrawn: 'not authorised', and nothing more is written", x.status === "not-authorised" && w.audit.length === 1 && w.marks.length === 1);
  for (const [why, label] of [["", "no reason"], ["fired", "a reason that is not one of the four"], ["Retired ", "wrong case and a space"]] as const) {
    const before = w.audit.length;
    ok(`${label}: refused, and nothing changes`, (await withdrawImsAccess(dbOf(w), HOD, "498880", why)).status === "invalid" && w.audit.length === before && !w.roster.get("498880")?.withdrawn);
  }
  for (const why of ["retired", "deceased", "transferred", "suspended"]) {
    const w2 = world();
    ok(`the reason '${why}' is accepted`, (await withdrawImsAccess(dbOf(w2), HOD, "340090", why)).status === "ok" && w2.roster.get("340090")?.withdrawn === why);
  }
  x = await withdrawImsAccess(dbOf(w), HOD, "498880", "retired");
  ok("the LAST super admin cannot be withdrawn: IMS must keep one", x.status === "last-super-admin" && !w.roster.get("498880")?.withdrawn && w.audit.length === 1);
  await authoriseImsAccess(dbOf(w), HOD, { ticket: "556677", imsRole: "sys_admin" });
  x = await withdrawImsAccess(dbOf(w), HOD, "498880", "suspended");
  ok("with another super admin in place the first can be withdrawn", x.status === "ok" && w.roster.has("498880") && w.roster.get("498880")?.withdrawn === "suspended");
  x = await withdrawImsAccess(dbOf(w), HOD, "556677", "retired");
  ok("a withdrawn super admin does not count: the one left is the last", x.status === "last-super-admin");
  x = await withdrawImsAccess(dbOf(w), STRANGER, "556677", "retired");
  ok("a stranger cannot withdraw (nothing changes)", x.status === "forbidden" && !w.roster.get("556677")?.withdrawn);
  // authorising a withdrawn person again
  const back = await authoriseImsAccess(dbOf(w), DELEGATE, { ticket: "340090", imsRole: "admin" });
  ok("a withdrawn person can be authorised again: the same line is made active, and the history says so", back.status === "ok" && back.change === "restored" && w.roster.get("340090")?.withdrawn === undefined && w.audit[w.audit.length - 1].action === "authorise");

  // ---- the requests ----
  w = world();
  const ctx = (actor: Actor | null): ApiContext => ({ ...open, actor, db: dbOf(w), findByName: async () => [], findByTicket: async (t) => (w.users.has(t) ? [{ ticketNo: t, name: w.users.get(t)! } as never] : []) });
  ok("no sign-in: 401", (await handleImsAccessAdmin({ op: "list" }, ctx(null))).status === 401);
  ok("withdrawing through the request takes the reason from the request, and refuses without it", ((await handleImsAccessAdmin({ op: "withdraw", ticket: "340090", password: "x" }, ctx(HOD))).body.result as { status: string }).status === "invalid" && ((await handleImsAccessAdmin({ op: "withdraw", ticket: "340090", reason: "retired", password: "x" }, ctx(HOD))).body.result as { status: string }).status === "ok");
  w = world();
  ok("a stranger: 403 on every operation but 'me'", (await handleImsAccessAdmin({ op: "list" }, ctx(STRANGER))).status === 403 && (await handleImsAccessAdmin({ op: "authorise", ticket: "412345", imsRole: "admin", password: "x" }, ctx(STRANGER))).status === 403 && (await handleImsAccessAdmin({ op: "me" }, ctx(STRANGER))).body.role === null);
  ok("an unknown operation: 400", (await handleImsAccessAdmin({ op: "drop" }, ctx(HOD))).status === 400);
  const list = await handleImsAccessAdmin({ op: "list" }, ctx(DELEGATE));
  ok("a delegate sees the list, super admins first", list.status === 200 && (list.body.people as Array<{ ticket: string }>)[0].ticket === "498880");
  const auth = await handleImsAccessAdmin({ op: "authorise", ticket: "412345", imsRole: "admin", password: "x" }, ctx(DELEGATE));
  ok("a delegate authorises through the request", (auth.body.result as { status: string }).status === "ok" && w.roster.has("412345"));
  ok("an unknown ticket is told so", ((await handleImsAccessAdmin({ op: "authorise", ticket: "777777", imsRole: "admin", password: "x" }, ctx(HOD))).body.result as { status: string; reason: string }).reason === "No employee with this ticket number was found.");
  ok("who may use this tool is the HOD's alone: a delegate gets 403 for delegates, grant and revoke", (await Promise.all(["delegates", "grant", "revoke"].map((o) => handleImsAccessAdmin({ op: o, ticket: "412345", password: "x" }, ctx(DELEGATE))))).every((a) => a.status === 403));

  console.log(`imsAccess selftest: ${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
}
void main();
