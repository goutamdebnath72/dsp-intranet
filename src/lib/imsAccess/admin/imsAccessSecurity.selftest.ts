// src/lib/imsAccess/admin/imsAccessSecurity.selftest.ts
// Run with: npx tsx src/lib/imsAccess/admin/imsAccessSecurity.selftest.ts
// The security rules of the IMS access manager: the code asked for by its request (the code itself is the shared step-up door), the password for a change, who may give the Super admin right,
// the strict origin, the alert to the HOD, the sender, and the tool's own database sign-in. No phone, no network, no database.

import { HOD_CIT_TICKET } from "@/lib/constants";
import { handleImsAccessAdmin, isStrictSameOrigin, type ApiContext } from "./api";
import { httpSmsSender, senderFromEnv } from "@/lib/security/otpSender";
import { tellHod } from "./alert";
import { imsAccessDb, NotSecurelySetUp } from "./restrictedDb";
import type { Actor, FacilityDb, QueryFn } from "@/lib/facility/types";

let pass = 0, fail = 0;
const ok = (name: string, c: unknown, d = "") => { if (c) pass++; else { fail++; console.log("FAIL", name, d); } };

const SECRET = "test-secret-not-real";
const NOW = 1_800_000_000_000;
const REG = { channel: "sms" as const, to: "9000000001" };
const DEV = { NODE_ENV: "development", OTP_DEV_ALT_MOBILE: "+91 90000-00002" };
const PROD = { NODE_ENV: "production", OTP_DEV_ALT_MOBILE: "9000000002" };
const PHASE_PROD = { NODE_ENV: "development", APP_PHASE: "production", OTP_DEV_ALT_MOBILE: "9000000002" };

async function main() {
  // (the one-time code, its pass, where it may go and the withdrawal of a pass are in dsp-shared/stepUp.selftest.ts and src/lib/stepUp/coverage.selftest.ts: one module for every place)

  // ---- the admin request: code, password, Super admin ----
  const world = { roster: new Map<string, { role: string; withdrawn?: boolean }>([["498880", { role: "sys_admin" }], ["340090", { role: "admin" }]]) };
  const q: QueryFn = async (sql, prm = []) => {
    const s = sql.replace(/\s+/g, " ").trim();
    if (s.startsWith("SELECT pg_advisory_xact_lock")) return [];
    if (s.startsWith("SELECT 1 FROM public.facility_delegate")) return String(prm[1]) === "499119" ? [{ x: 1 }] : [];
    if (s.startsWith('SELECT name FROM public."user"')) return [{ name: "Some One" }];
    if (s.startsWith("SELECT ims_role, withdrawn_at FROM ims.cit_roster")) { const x = world.roster.get(String(prm[0])); return x ? [{ ims_role: x.role, withdrawn_at: x.withdrawn ? "x" : null }] : []; }
    if (s.startsWith("SELECT ims_role, full_name, withdrawn_at FROM ims.cit_roster")) { const x = world.roster.get(String(prm[0])); return x ? [{ ims_role: x.role, full_name: "N", withdrawn_at: x.withdrawn ? "x" : null }] : []; }
    if (s.startsWith("SELECT count(*)::int")) return [{ n: 5 }];
    if (s.startsWith("INSERT INTO ims.cit_roster")) { world.roster.set(String(prm[0]), { role: String(prm[1]) }); return []; }
    if (s.startsWith("UPDATE ims.cit_roster SET ims_role")) { world.roster.set(String(prm[0]), { role: String(prm[1]) }); return []; }
    if (s.startsWith("UPDATE ims.cit_roster SET withdrawn_at")) { world.roster.get(String(prm[0]))!.withdrawn = true; return []; }
    if (s.startsWith("INSERT INTO public.facility_audit")) return [];
    if (s.startsWith("SELECT r.ticket_no, r.ims_role")) return [];
    throw new Error("unknown: " + s.slice(0, 80));
  };
  const db: FacilityDb = { run: (fn) => fn(q) };
  const HOD: Actor = { ticket: HOD_CIT_TICKET, name: "The HOD" };
  const DEL: Actor = { ticket: "499119", name: "A Delegate" };
  const api = (actor: Actor | null, o: Partial<ApiContext> = {}): ApiContext => ({ actor, db, findByName: async () => [], findByTicket: async (t) => [{ ticketNo: t, name: "Some One" } as never], otpRequired: true, otpOk: true, checkPassword: async (_t, pw) => ({ ok: pw === "right" }), ...o });
  let a = await handleImsAccessAdmin({ op: "list" }, api(HOD, { otpOk: false }));
  ok("without the pass of a typed code, every operation is refused (403, code otp_required), even for the HOD", a.status === 403 && a.body.code === "otp_required");
  ok("the same for a delegate and for every operation", (await Promise.all(["list", "find-person", "authorise", "withdraw", "audit"].map((op) => handleImsAccessAdmin({ op, password: "right" }, api(DEL, { otpOk: false }))))).every((x) => x.status === 403 && x.body.code === "otp_required"));
  ok("'me' still answers (the screen needs it to draw itself)", (await handleImsAccessAdmin({ op: "me" }, api(HOD, { otpOk: false }))).status === 200);
  ok("a stranger is refused before the code is even asked", (await handleImsAccessAdmin({ op: "list" }, api({ ticket: "490001", name: "S" }, { otpOk: false }))).body.code === undefined);
  a = await handleImsAccessAdmin({ op: "list" }, api(DEL));
  ok("with the pass, reading needs no password", a.status === 200);
  for (const op of ["authorise", "withdraw", "grant", "revoke"]) {
    const none = await handleImsAccessAdmin({ op, ticket: "412345", imsRole: "admin", reason: "retired" }, api(HOD));
    const wrong = await handleImsAccessAdmin({ op, ticket: "412345", imsRole: "admin", reason: "retired", password: "wrong" }, api(HOD));
    ok(`${op}: no password, or a wrong one, changes nothing (403, code password)`, none.status === 403 && none.body.code === "password" && wrong.status === 403 && wrong.body.code === "password" && !world.roster.has("412345"));
  }
  a = await handleImsAccessAdmin({ op: "authorise", ticket: "412345", imsRole: "admin", password: "x" }, api(HOD, { checkPassword: async () => ({ ok: false, locked: true }) }));
  ok("too many wrong passwords: 429", a.status === 429 && a.body.code === "password_locked");
  a = await handleImsAccessAdmin({ op: "authorise", ticket: "412345", imsRole: "admin", password: "right" }, api(DEL));
  ok("the right password lets an ordinary admin be authorised, and the alert line is for the HOD's phone (tickets only, no names)", a.status === 200 && world.roster.get("412345")?.role === "admin" && /^IMS access: 499119 authorised 412345 as Admin\.$/.test(a.alert ?? ""));
  a = await handleImsAccessAdmin({ op: "authorise", ticket: "412346", imsRole: "sys_admin", password: "right" }, api(DEL));
  ok("a DELEGATE cannot give the Super admin right (HOD only): nothing written, no alert", (a.body.result as { status: string }).status === "hod-only" && !world.roster.has("412346") && !a.alert);
  a = await handleImsAccessAdmin({ op: "authorise", ticket: "340090", imsRole: "sys_admin", password: "right" }, api(DEL));
  ok("nor promote an admin to Super admin", (a.body.result as { status: string }).status === "hod-only" && world.roster.get("340090")?.role === "admin");
  a = await handleImsAccessAdmin({ op: "authorise", ticket: "498880", imsRole: "admin", password: "right" }, api(DEL));
  ok("nor demote a Super admin", (a.body.result as { status: string }).status === "hod-only" && world.roster.get("498880")?.role === "sys_admin");
  a = await handleImsAccessAdmin({ op: "withdraw", ticket: "498880", reason: "retired", password: "right" }, api(DEL));
  ok("nor withdraw a Super admin", (a.body.result as { status: string }).status === "hod-only" && !world.roster.get("498880")?.withdrawn);
  a = await handleImsAccessAdmin({ op: "authorise", ticket: "412346", imsRole: "sys_admin", password: "right" }, api(HOD));
  ok("the HOD can give the Super admin right", (a.body.result as { status: string }).status === "ok" && world.roster.get("412346")?.role === "sys_admin" && /as Super admin/.test(a.alert ?? ""));
  a = await handleImsAccessAdmin({ op: "withdraw", ticket: "340090", reason: "suspended", password: "right" }, api(DEL));
  ok("a delegate may withdraw an ordinary admin, and the alert names the reason", (a.body.result as { status: string }).status === "ok" && /withdrew 340090 \(suspended\)/.test(a.alert ?? ""));
  ok("the alert line carries no name", !/Some One/.test(a.alert ?? ""));

  // ---- origin ----
  ok("strict origin: no origin is refused (the other tools let it pass), another site is refused, this site is let in", !isStrictSameOrigin(null, "x.sail.in") && !isStrictSameOrigin("", "x.sail.in") && !isStrictSameOrigin("https://evil.example", "x.sail.in") && !isStrictSameOrigin("https://x.sail.in", null) && !isStrictSameOrigin("not a url", "x.sail.in") && isStrictSameOrigin("https://x.sail.in", "x.sail.in") && isStrictSameOrigin("http://localhost:3000", "localhost:3000"));

  // ---- the sender ----
  const calls: Array<{ url: string; init: RequestInit }> = [];
  const fetchOk = (async (url: string, init: RequestInit) => { calls.push({ url, init }); return { ok: true, status: 200 } as Response; }) as unknown as typeof fetch;
  await httpSmsSender("https://sms.example/send?key=SECRET&n={to}&t={message}", "Authorization: Bearer TOK", fetchOk).send({ channel: "sms", to: "9000000001" }, "123456 is your code & more");
  ok("the gateway call: number and text URL-encoded in place, the key header sent, no redirect followed", calls[0].url === "https://sms.example/send?key=SECRET&n=9000000001&t=123456%20is%20your%20code%20%26%20more" && (calls[0].init.headers as Record<string, string>).Authorization === "Bearer TOK" && calls[0].init.redirect === "error");
  ok("a gateway that answers 500 is a failed send", await httpSmsSender("https://sms.example/{to}/{message}", undefined, (async () => ({ ok: false, status: 500 })) as unknown as typeof fetch).send({ channel: "sms", to: "1" }, "m").then(() => false, () => true));
  ok("an e-mail destination is refused by the SMS gateway", await httpSmsSender("https://sms.example/{to}/{message}", undefined, fetchOk).send({ channel: "email", to: "a@b.in" }, "m").then(() => false, () => true));
  ok("the sender from the environment: nothing set = not configured; a web address without the two places, or not https, is ignored", await senderFromEnv({}).send({ channel: "sms", to: "1" }, "m").then(() => false, (e: Error) => e.name === "OtpNotConfigured") && await senderFromEnv({ OTP_SMS_URL: "https://sms.example/send" }).send({ channel: "sms", to: "1" }, "m").then(() => false, (e: Error) => e.name === "OtpNotConfigured") && await senderFromEnv({ OTP_SMS_URL: "http://sms.example/{to}/{message}" }).send({ channel: "sms", to: "1" }, "m").then(() => false, (e: Error) => e.name === "OtpNotConfigured"));
  ok("the console echo is for a developer's machine only: in production it is ignored", await senderFromEnv({ PASSWORD_OTP_DEV_ECHO: "true", NODE_ENV: "production" }).send({ channel: "sms", to: "1" }, "m").then(() => false, (e: Error) => e.name === "OtpNotConfigured"));

  // ---- the alert ----
  const told: string[] = [];
  const logs: string[] = [];
  ok("the alert is sent to the HOD's number", await tellHod({ send: async (d, m) => { told.push(d.to + ":" + m); } }, REG, "IMS access: x.") && /^9000000001:IMS access: x\./.test(told[0]));
  ok("no number on record: not sent, and no error", (await tellHod({ send: async () => { throw new Error("must not be called"); } }, null, "x")) === false);
  ok("a gateway that fails never breaks the change: false, and the reason is only logged (never the number or the text)", (await tellHod({ send: async () => { throw new Error("down"); } }, REG, "secret line", (m) => logs.push(m))) === false && logs.length === 1 && !/9000000001|secret line/.test(logs[0]));

  // ---- the tool's own database sign-in ----
  const fakeDs = {} as never;
  ok("in production without its own sign-in the tool refuses to run (it never falls back to the owner's sign-in)", (() => { try { imsAccessDb(fakeDs, { NODE_ENV: "production" }); return false; } catch (e) { return e instanceof NotSecurelySetUp; } })() && (() => { try { imsAccessDb(fakeDs, { NODE_ENV: "development", APP_PHASE: "production" }); return false; } catch (e) { return e instanceof NotSecurelySetUp; } })());
  ok("on a developer's machine without it the ordinary connection is used", typeof imsAccessDb(fakeDs, { NODE_ENV: "development" }).run === "function");

  console.log(`imsAccess security selftest: ${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
}
void main();
