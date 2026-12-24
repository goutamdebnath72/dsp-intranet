// src/app/api/ims-access/admin/route.ts
//
// POST /api/ims-access/admin
// The endpoint of the IMS access manager (Modular Facility Kit). In the order of src/lib/imsAccess/admin/api.ts: strict same-origin (no origin = refused), a limit per person, the sign-in session, the kit's authority, the one-time code's pass,
// the person's password for a change, then the rules. It writes with its own database sign-in (restrictedDb.ts). A change is told to the HOD's phone (alert.ts).

import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { createLimiter, retryHeaders } from "dsp-shared/rateLimit";
import { errorReply, handleImsAccessAdmin, isStrictSameOrigin } from "@/lib/imsAccess/admin/api";
import { sessionActor } from "@/lib/imsAccess/admin/access";
import { imsAccessDb, NotSecurelySetUp } from "@/lib/imsAccess/admin/restrictedDb";
import { cookieOf, guardStepUp, stepUpCookieName, stepUpRequired } from "dsp-shared/stepUp";
import { STEP_UP_SCOPES } from "@/lib/stepUp/scopes";
import { sinceFor, stepUpSecret, stepUpSecure } from "@/lib/stepUp/runtime";
import { checkOwnPassword } from "@/lib/imsAccess/admin/ownPassword";
import { tellHod } from "@/lib/imsAccess/admin/alert";
import { HOD_CIT_TICKET } from "@/lib/constants";
import { destinationOf } from "@/lib/security/passwordRuntime";
import { senderFromEnv } from "@/lib/security/otpSender";

export const dynamic = "force-dynamic";
export const fetchCache = "force-no-store";

const pace = createLimiter({ max: 90, windowMs: 60_000 });
const NO_STORE = { "Cache-Control": "no-store" };

export async function POST(request: Request) {
  if (!isStrictSameOrigin(request.headers.get("origin"), request.headers.get("host"))) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403, headers: NO_STORE });
  }
  let body: unknown;
  try {
    const raw = await request.text();
    if (raw.length > 10_000) return NextResponse.json({ error: "Too large." }, { status: 413, headers: NO_STORE });
    body = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "Bad request." }, { status: 400, headers: NO_STORE });
  }
  try {
    const ds = await getDb();
    const actor = await sessionActor(ds);
    if (actor) {
      const turn = pace.take(actor.ticket);
      if (!turn.ok) return NextResponse.json({ error: "Too many requests. Please wait a moment." }, { status: 429, headers: retryHeaders(turn) });
    }
    const { searchEmployeesById, searchEmployeesByName } = await import("@/lib/search/employeeSearch");
    // THE CODE: the pass of scope "admin" (the same one that opens every admin page), good only for this person, and only if issued after his authority began (withdrawn = dead at once). Anything doubtful is "no pass".
    const scope = STEP_UP_SCOPES.admin;
    const since = actor ? await sinceFor(ds, actor.ticket, scope.name) : null;
    const passOk = guardStepUp({ scope, env: process.env, ticket: actor?.ticket ?? null, since, pass: cookieOf(request.headers.get("cookie"), stepUpCookieName(scope)), secret: stepUpSecret(), now: Date.now(), secure: stepUpSecure() }).ok;
    const out = await handleImsAccessAdmin(body, {
      actor,
      db: imsAccessDb(ds),
      findByName: (name) => searchEmployeesByName(ds, name),
      findByTicket: (ticket) => searchEmployeesById(ds, { kind: "ticket", value: ticket }),
      otpRequired: stepUpRequired(process.env),
      otpOk: passOk,
      checkPassword: (ticket, password) => checkOwnPassword(ds, ticket, password),
    });
    if (out.alert) {
      // to the HOD's OWN number on record, never to a developer's test number; the change already stands, so a failure here is only logged
      void destinationOf(HOD_CIT_TICKET).then((hod) => tellHod(senderFromEnv(process.env), hod, out.alert!)).catch(() => undefined);
    }
    return NextResponse.json(out.body, { status: out.status, headers: NO_STORE });
  } catch (e) {
    if (e instanceof NotSecurelySetUp) return NextResponse.json({ error: "This tool is not set up securely yet (its own database sign-in is missing). Ask the developer." }, { status: 503, headers: NO_STORE });
    console.error("[ims-access/admin] route error:", e);
    const out = errorReply(e);
    return NextResponse.json(out.body, { status: out.status, headers: NO_STORE });
  }
}
