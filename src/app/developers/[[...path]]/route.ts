// src/app/developers/[[...path]]/route.ts
//
// GET /developers and /developers/<file>: the developer reference (everything under developer-docs/, built by scripts/docs/build-api-docs.mjs, `npm run docs:api`), shown only to a signed-in person.
// The one implementation (the sign-in check, the path guard, the file types, the off switch) lives in dsp-shared (developerDocsRoute.ts); this file only says how the intranet tells a signed-in person (getSessionTicket, src/lib/apiAuth.ts) and how its notice looks.
import { createDeveloperDocsRoute } from "dsp-shared/developerDocsRoute";
import { getSessionTicket } from "@/lib/apiAuth";

export const dynamic = "force-dynamic";

export const GET = createDeveloperDocsRoute({
  signedIn: async () => !!(await getSessionTicket()),
  brand: { badge: "DSP", from: "#ff8a3d", to: "#ffb454", ink: "#1a0d03", backText: "Back to the intranet", signInTo: "the intranet" },
});
