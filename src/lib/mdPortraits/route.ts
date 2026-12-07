// src/lib/mdPortraits/route.ts
//
// THE ANSWER OF /api/md-portrait/<id>: the portrait of one head of the plant, to a SIGNED-IN person only, and only to a page that shows it. Written as a function of two things (who is signed in, how to reach the database) so that it is
// tested without either (route.selftest.ts); the route file only supplies them.
//   - nobody signed in            401 (the card then shows the initials)
//   - the address opened on its own (typed, "Open image in new tab", a frame)   403: the picture is shown in pages only (dsp-shared/pictureGuard)
//   - an id that is not one of the heads, or has no row yet (table not made, picture not loaded)   404
//   - otherwise the picture (kept out of other sites' pages, Cross-Origin-Resource-Policy, and out of search engines), with its fingerprint as ETag: the browser keeps it and asks again each time (private, no-cache), and a repeat costs a 304 with no bytes
// Nothing here writes: loading is a separate, deliberate step (scripts/load-md-portraits.ts).

import { pictureRouteAllowed, refusePicture } from "dsp-shared/pictureGuard";
import { HEADS } from "@/tools/dsphistory/heads";
import { createPortraitStore, type PortraitQuery } from "./store";

export interface PortraitRouteConfig {
  /** True when somebody is signed in (the server-side session, never anything the browser says). */
  signedIn: () => Promise<boolean>;
  query: () => Promise<PortraitQuery>;
}

const PRIVATE = { "Cache-Control": "private, no-cache" };
const empty = (status: number, extra: Record<string, string> = {}) => new Response(null, { status, headers: { ...PRIVATE, ...extra } });

export function createPortraitRoute(config: PortraitRouteConfig) {
  return async function GET(request: Request, id: string): Promise<Response> {
    if (!pictureRouteAllowed(request.headers)) return refusePicture();
    if (!(await config.signedIn())) return empty(401);
    if (!HEADS.some((h) => h.id === id)) return empty(404); // only the heads' own ids are ever sent to the database
    let picture;
    try {
      picture = await createPortraitStore(await config.query()).get(id);
    } catch {
      return empty(404); // a missing table or a broken connection shows the initials, never an error page
    }
    if (!picture) return empty(404);
    const etag = `"${picture.sha256}"`;
    if (request.headers.get("if-none-match") === etag) return empty(304, { ETag: etag });
    return new Response(new Uint8Array(picture.bytes), { headers: { ...PRIVATE, ETag: etag, "Content-Type": picture.mime, "X-Content-Type-Options": "nosniff", "Cross-Origin-Resource-Policy": "same-origin", "X-Robots-Tag": "noindex, noimageindex" } });
  };
}
