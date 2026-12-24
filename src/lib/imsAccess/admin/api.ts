// src/lib/imsAccess/admin/api.ts
//
// The HTTP dispatch of the IMS access manager (Modular Facility Kit). POST /api/ims-access/admin  { op: "me" | "list" | "find-person" | "authorise" | "withdraw" | "delegates" | "grant" | "revoke" | "audit", ... }.
// The person is the SIGN-IN SESSION's; every rule is decided here, on the server, whatever the panel shows. In the order they are asked:
//   1. a request with no origin, or from another site, is refused (isStrictSameOrigin; the route does it first);
//   2. nobody signed in: 401;  signed in without authority over this tool: 403;
//   3. THE CODE: every operation but `me` needs the pass given by a typed one-time code (dsp-shared/stepUp, the pass of scope "admin", the same as every admin page): 403 with code "otp_required";
//   4. A CHANGE (authorise, withdraw, grant, revoke) also needs the person's own PASSWORD typed again, checked like at sign-in: 403 with code "password";
//   5. the rules of the tool itself (store.ts): who may give which right (the Super admin right is the HOD's alone), the last Super admin, the four reasons for a withdrawal.
//   me, list, find-person, authorise, withdraw, audit  -> the HOD of C&IT and every delegate
//   delegates, grant, revoke                           -> the HOD only (who may use this tool)
// A successful change also says, in `alert`, the one line the route sends to the HOD's phone (src/lib/imsAccess/admin/alert.ts), so a change nobody expected is seen within minutes.

import { authorityOf } from "@/lib/facility/authority";
import { resolveGrantTarget } from "@/lib/facility/authorise";
import type { Actor } from "@/lib/facility/types";
import type { EmployeeResult } from "@/lib/search/employeeSearch";
import { findPeopleToAuthorise } from "@/lib/accessLog/admin/api";
import * as store from "./store";
import type { ImsAccessDb } from "./store";
import { IMS_ROLE_LABEL, isImsRole } from "./types";

export interface ApiContext {
  actor: Actor | null;
  db: ImsAccessDb;
  findByName: (name: string) => Promise<EmployeeResult[]>;
  findByTicket: (ticket: string) => Promise<EmployeeResult[]>;
  /** Is a one-time code asked for at all here, and has this browser a valid pass? (dsp-shared/stepUp) */
  otpRequired: boolean;
  otpOk: boolean;
  /** Is this the person's own password? The route counts the wrong tries and locks (5 in 15 minutes); `locked` says so. */
  checkPassword: (ticket: string, password: string) => Promise<{ ok: boolean; locked?: boolean }>;
}

export interface ApiReply {
  status: number;
  body: Record<string, unknown>;
  /** One line for the HOD's phone, when something was changed */
  alert?: string;
}

const reply = (status: number, body: Record<string, unknown>, alert?: string): ApiReply => ({ status, body, ...(alert ? { alert } : {}) });
const text = (v: unknown, max = 200): string => String(v ?? "").slice(0, max);

/** Only this site's own pages may call: a request with NO origin is refused too (written once in dsp-shared/stepUp). */
export { isStrictSameOrigin } from "dsp-shared/stepUp";

const OPS = new Set(["me", "list", "find-person", "authorise", "withdraw", "delegates", "grant", "revoke", "audit"]);
const HOD_OPS = new Set(["delegates", "grant", "revoke"]);
const CHANGE_OPS = new Set(["authorise", "withdraw", "grant", "revoke"]);

export function errorReply(e: unknown): ApiReply {
  const err = e as { code?: string; message?: string; driverError?: { code?: string } };
  const code = err?.code ?? err?.driverError?.code;
  const message = String(err?.message ?? "");
  if (code === "42P01" && /cit_roster/.test(message)) {
    return reply(503, { error: "The IMS roster table (ims.cit_roster) does not exist yet. Run sql/postgres/13_cit_role_roster.sql of the IMS project once.", setupNeeded: true });
  }
  if (code === "42P01" && /facility_delegate|facility_audit/.test(message)) {
    return reply(503, { error: "The shared facility tables have not been created yet. Run src/lib/nl2sql/sql/17_facility_kit.sql once in the Supabase SQL editor.", setupNeeded: true });
  }
  if (code === "42703" && /withdrawn|withdraw_reason/.test(message)) {
    return reply(503, { error: "The IMS roster has not been prepared for withdrawals yet. Run sql/postgres/16_cit_roster_withdraw.sql of the IMS project once.", setupNeeded: true });
  }
  if (code === "42501") {
    return reply(503, { error: "The database sign-in of this tool may not do this. Ask the database owner (src/lib/nl2sql/sql/34_ims_access_role.sql).", setupNeeded: true });
  }
  return reply(500, { error: "The IMS access manager could not process the request just now. Please try again." });
}

export async function handleImsAccessAdmin(body: unknown, ctx: ApiContext): Promise<ApiReply> {
  const b = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
  const op = typeof b.op === "string" ? b.op : "";
  if (!OPS.has(op)) return reply(400, { error: `Unknown operation: ${op}` });

  const { actor } = ctx;
  if (!actor) return reply(401, { error: "Please sign in to use the IMS access manager." });

  const authority = await ctx.db.run((q) => authorityOf(q, "ims_access", actor.ticket));
  if (op === "me") return reply(200, { role: authority, name: actor.name, ticket: actor.ticket });
  if (!authority) return reply(403, { error: "Only the HOD of C&IT, or a person he has authorised, can manage who may use IMS as an admin or super admin." });
  if (HOD_OPS.has(op) && authority !== "hod") return reply(403, { error: "Only the HOD of C&IT can authorise or withdraw the people who manage IMS access." });

  if (ctx.otpRequired && !ctx.otpOk) return reply(403, { error: "Type the one-time code sent to your phone first.", code: "otp_required" });

  if (CHANGE_OPS.has(op)) {
    const pw = typeof b.password === "string" ? b.password : "";
    if (!pw) return reply(403, { error: "Type your password to confirm this change.", code: "password" });
    const check = await ctx.checkPassword(actor.ticket, pw);
    if (check.locked) return reply(429, { error: "Too many wrong passwords. Please wait a few minutes.", code: "password_locked" });
    if (!check.ok) return reply(403, { error: "That password is not correct.", code: "password" });
  }

  if (op === "list") return reply(200, { people: await store.listImsAccess(ctx.db) });

  if (op === "find-person") return reply(200, { people: await findPeopleToAuthorise(text(b.q, 100), ctx) });

  if (op === "authorise") {
    const t = await resolveGrantTarget(b, ctx.findByTicket);
    if (!t.ok) return reply(200, { result: { status: "invalid", reason: t.reason } });
    const result = await store.authoriseImsAccess(ctx.db, actor, { ticket: t.ticket, imsRole: text(b.imsRole, 20) });
    const role = isImsRole(b.imsRole) ? IMS_ROLE_LABEL[b.imsRole] : "";
    return reply(200, { result }, result.status === "ok" ? `IMS access: ${actor.ticket} ${result.change === "changed" ? "changed" : "authorised"} ${t.ticket} as ${role}.` : undefined);
  }

  if (op === "withdraw") {
    const ticket = text(b.ticket, 20);
    if (!ticket) return reply(400, { error: "Missing ticket to withdraw." });
    const result = await store.withdrawImsAccess(ctx.db, actor, ticket, text(b.reason, 20));
    return reply(200, { result }, result.status === "ok" ? `IMS access: ${actor.ticket} withdrew ${ticket} (${text(b.reason, 20)}).` : undefined);
  }

  if (op === "delegates") return reply(200, { delegates: await store.listImsAccessDelegates(ctx.db) });

  if (op === "grant") {
    const t = await resolveGrantTarget(b, ctx.findByTicket);
    if (!t.ok) return reply(200, { result: { status: "invalid", reason: t.reason } });
    const result = await store.grantImsAccessDelegate(ctx.db, actor, { ticket: t.ticket, name: t.name, confirmNonExecutive: t.confirmNonExecutive });
    return reply(200, { result }, result.status === "ok" ? `IMS access manager: ${actor.ticket} authorised ${t.ticket} to manage IMS access.` : undefined);
  }

  if (op === "revoke") {
    const ticket = text(b.ticket, 20);
    if (!ticket) return reply(400, { error: "Missing ticket to withdraw." });
    const result = await store.revokeImsAccessDelegate(ctx.db, actor, ticket);
    return reply(200, { result }, result.status === "ok" ? `IMS access manager: ${actor.ticket} withdrew ${ticket} from managing IMS access.` : undefined);
  }

  if (op === "audit") return reply(200, { audit: await store.imsAccessRecentAudit(ctx.db) });

  return reply(400, { error: "Unhandled operation." });
}
