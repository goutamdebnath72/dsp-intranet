// src/app/api/avatar/route.ts
//
// THE PICTURE OF THE SIGNED-IN PERSON, the same one ESS and IMS show (one row of ess.profile_photo; all the work is dsp-shared/profilePictureRoute, written once for the three apps).
// GET: the picture of the signed-in person, nobody else's: the ticket comes from the sign-in session, never from the address. No picture gives 404 (the top bar then shows the initials).
// POST (multipart, one "file") and DELETE: put / replace / remove it. A JPEG, PNG or WebP of at most 200 KB, judged by its first bytes; refused for another site and past ten a minute.
// What is the intranet's own here is only WHO is signed in and how to reach the database (the intranet's own sign-in to it, which already owns the table).

import { createPictureRoute } from "dsp-shared/profilePictureRoute";
import { getSessionTicket } from "@/lib/apiAuth";
import { getDb } from "@/lib/db";

export const dynamic = "force-dynamic";

const handlers = createPictureRoute({
  whoAmI: async () => {
    const ticket = await getSessionTicket();
    return ticket ? { ticket } : null;
  },
  query: async () => {
    const db = await getDb();
    return (sql, params) => db.query(sql, params);
  },
});

export const GET = handlers.GET;
export const POST = handlers.POST;
export const DELETE = handlers.DELETE;
