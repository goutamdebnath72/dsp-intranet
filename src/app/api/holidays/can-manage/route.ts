// src/app/api/holidays/can-manage/route.ts
//
// GET /api/holidays/can-manage -> { can: boolean, ticket?: string }  (the ticket is the asking person's own, sent back only when they may manage: the search window's address carries it, and the answer fetched ahead needs the same address)
// Does the signed-in person hold the authority to manage holidays (the HOD of C&IT or an authorised delegate)? The People & Events calendar uses it to switch its "+" on or off (my request, 2026-12-29). It only ANSWERS; it opens and changes nothing:
// the Holiday Manager itself still checks the authority, and the typed one-time code, on every call of /api/holidays/admin. The rule is the one the search bar uses (authorityForTicket).

import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { getSessionTicket } from "@/lib/apiAuth";
import { authorityForTicket } from "@/lib/holidays/admin/access";

export const dynamic = "force-dynamic";
export const fetchCache = "force-no-store";

export async function GET() {
  const headers = { "Cache-Control": "no-store" };
  try {
    const ticket = await getSessionTicket();
    if (!ticket) return NextResponse.json({ can: false }, { headers });
    const role = await authorityForTicket(await getDb(), ticket);
    return NextResponse.json(role ? { can: true, ticket } : { can: false }, { headers });
  } catch {
    return NextResponse.json({ can: false }, { headers });
  }
}
