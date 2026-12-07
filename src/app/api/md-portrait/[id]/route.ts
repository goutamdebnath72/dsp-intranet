// src/app/api/md-portrait/[id]/route.ts
//
// GET /api/md-portrait/<id>   the portrait of one head of the plant (the DSP story card, tab "Heads of DSP"), kept in the database (public.md_portrait) and given to signed-in people only.
// All of it is in src/lib/mdPortraits/route.ts; this file says who is signed in and how to reach the database.

import { getSessionTicket } from "@/lib/apiAuth";
import { getDb } from "@/lib/db";
import { createPortraitRoute } from "@/lib/mdPortraits/route";

export const dynamic = "force-dynamic";

const answer = createPortraitRoute({
  signedIn: async () => (await getSessionTicket()) !== null,
  query: async () => {
    const db = await getDb();
    return (sql, params) => db.query(sql, params);
  },
});

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return answer(request, (await params).id);
}
