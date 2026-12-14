// src/app/api/step-up/route.ts
//
// POST /api/step-up  { scope, op: "status" | "send" | "verify", to?, code? }: the one-time code that opens a gated place (see src/lib/stepUp/scopes.ts). ONE route for every scope; the rules are dsp-shared/stepUp handleStepUp.
// Strict same-origin (no Origin = refused), a limit per person, nothing cached, an unknown scope refused, and only a person authorised NOW for the scope (asked of the database) may ask for a code or learn anything.

import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { createLimiter, retryHeaders } from "dsp-shared/rateLimit";
import { cookieOf, handleStepUp, isStrictSameOrigin, stepUpCookieName } from "dsp-shared/stepUp";
import { getSessionTicket } from "@/lib/apiAuth";
import { destinationOf, otpDeps, sailEmailOf, tablesReady } from "@/lib/security/passwordRuntime";
import { STEP_UP_SCOPES, isScopeName } from "@/lib/stepUp/scopes";
import { sinceFor, stepUpSecret, stepUpSecure } from "@/lib/stepUp/runtime";

export const dynamic = "force-dynamic";
export const fetchCache = "force-no-store";

const pace = createLimiter({ max: 12, windowMs: 60_000 });
const NO_STORE = { "Cache-Control": "no-store" };

export async function POST(request: Request) {
  if (!isStrictSameOrigin(request.headers.get("origin"), request.headers.get("host"))) return NextResponse.json({ error: "Forbidden" }, { status: 403, headers: NO_STORE });
  let body: Record<string, unknown>;
  try {
    const raw = await request.text();
    if (raw.length > 2_000) return NextResponse.json({ error: "Too large." }, { status: 413, headers: NO_STORE });
    const parsed = JSON.parse(raw);
    body = parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : {};
  } catch {
    return NextResponse.json({ error: "Bad request." }, { status: 400, headers: NO_STORE });
  }
  if (!isScopeName(body.scope)) return NextResponse.json({ error: "Unknown operation." }, { status: 400, headers: NO_STORE });
  const scope = STEP_UP_SCOPES[body.scope];
  try {
    const ticket = await getSessionTicket();
    if (ticket) {
      const turn = pace.take(`${scope.name}:${ticket}`);
      if (!turn.ok) return NextResponse.json({ error: "Too many requests. Please wait a moment." }, { status: 429, headers: retryHeaders(turn) });
    }
    const ds = await getDb();
    const secret = stepUpSecret();
    const since = ticket ? await sinceFor(ds, ticket, scope.name) : null;
    const op = body.op;
    const needsCodeMachinery = op === "send" || op === "verify";
    const od = needsCodeMachinery && ticket && since !== null && secret && (await tablesReady()) ? await otpDeps() : null;
    const out = await handleStepUp(body, {
      scope,
      env: process.env,
      ticket,
      since,
      registered: ticket && since !== null && (op === "send" || op === "status") ? await destinationOf(ticket) : null,
      sailEmail: ticket && since !== null && (op === "send" || op === "status") ? await sailEmailOf(ticket) : null,
      pass: cookieOf(request.headers.get("cookie"), stepUpCookieName(scope)),
      secret,
      now: Date.now(),
      otp: od,
      secure: stepUpSecure(),
    });
    // Development only, in this server's own console: the screen says only "could not be sent", so say here why.
    if (out.status === 502 && process.env.NODE_ENV !== "production") console.error("[step-up] code not sent: no SMS sender is set. Set PASSWORD_OTP_DEV_ECHO=true (prints the code here) or OTP_SMS_URL in .env.local, then restart the server.");
    const res = NextResponse.json(out.body, { status: out.status, headers: NO_STORE });
    if (out.setCookie) res.headers.append("Set-Cookie", out.setCookie);
    return res;
  } catch (e) {
    console.error("[step-up] route error:", e instanceof Error ? e.message : e);
    return NextResponse.json({ error: "The code service could not answer just now. Please try again." }, { status: 500, headers: NO_STORE });
  }
}
