// src/lib/stepUp/runtime.ts
//
// The server's wiring of the step-up door (dsp-shared/stepUp) to this app's session, database and secret. SERVER ONLY.
// stepUpGuard(request, ds, facility) is the one line every route of a gated tool makes, right after the same-origin check and before it does anything: it returns null to go on, or the refusal to send back.
// It FAILS CLOSED: no secret, a database that does not answer, a person not signed in or not authorised, a pass that is missing, old, forged, of another person or issued before his authority began: all are refusals, never a way in.

import { NextResponse } from "next/server";
import type { DataSource } from "typeorm";
import { cookieOf, guardStepUp, isStrictSameOrigin, stepUpCookieName } from "dsp-shared/stepUp";
import { getSessionTicket } from "@/lib/apiAuth";
import type { FacilityKey } from "@/lib/facility/registry";
import { authoritySince } from "./since";
import { STEP_UP_SCOPES, facilitiesOfScope, scopeNameOfFacility, type ScopeName } from "./scopes";

const NO_STORE = { "Cache-Control": "no-store" };

/** The secret that signs a pass: STEP_UP_SECRET when set (apart from the sign-in's), else the sign-in's own. */
export const stepUpSecret = (): string => (process.env.STEP_UP_SECRET ?? process.env.NEXTAUTH_SECRET ?? "").trim();
export const stepUpSecure = (): boolean => process.env.NODE_ENV === "production" || (process.env.NEXTAUTH_URL ?? "").startsWith("https://");

export async function sinceFor(ds: DataSource, ticket: string | null | undefined, scope: ScopeName): Promise<number | null> {
  return authoritySince(async (sql, params) => ds.query(sql, params as never[]), ticket, facilitiesOfScope(scope));
}

/** Null = go on. Otherwise the refusal (401 not signed in, 403 not authorised or code needed, 503 when this cannot be decided). */
export async function stepUpGuard(request: Request, ds: DataSource, facility: FacilityKey): Promise<NextResponse | null> {
  // a request with no Origin, or from another site, is refused here for EVERY gated tool (the tools' own older check lets a request with no Origin pass)
  if (!isStrictSameOrigin(request.headers.get("origin"), request.headers.get("host"))) return NextResponse.json({ error: "Forbidden" }, { status: 403, headers: NO_STORE });
  try {
    const ticket = await getSessionTicket();
    if (!ticket) return NextResponse.json({ error: "Please sign in." }, { status: 401, headers: NO_STORE });
    const scope = STEP_UP_SCOPES[scopeNameOfFacility(facility)];
    const out = guardStepUp({
      scope,
      env: process.env,
      ticket,
      since: await sinceFor(ds, ticket, scope.name),
      pass: cookieOf(request.headers.get("cookie"), stepUpCookieName(scope)),
      secret: stepUpSecret(),
      now: Date.now(),
      secure: stepUpSecure(),
    });
    if (out.ok) return null;
    const res = NextResponse.json(out.body, { status: out.status, headers: NO_STORE });
    if (out.setCookie) res.headers.append("Set-Cookie", out.setCookie);
    return res;
  } catch (e) {
    console.error("[step-up] guard error:", e instanceof Error ? e.message : e);
    return NextResponse.json({ error: "This could not be checked just now. Please try again." }, { status: 503, headers: NO_STORE });
  }
}
