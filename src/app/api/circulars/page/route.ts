// src/app/api/circulars/page/route.ts
//
// A circular's page picture, through the intranet (src/lib/circulars/pageAddress.ts says why): GET /api/circulars/page?u=<the page's storage address>. The storage address is checked (only the intranet's own circular pages), the picture is fetched with a time limit
// and a size ceiling, and it is answered ONLY to a page that shows it or to the app's own script: a request that is a navigation (the address typed, "Open image in new tab", a frame) is refused with 403 (dsp-shared/pictureGuard), and so is anything else off the list.
// I read nothing else from the caller.
import { pictureRouteAllowed, refusePicture } from "dsp-shared/pictureGuard";
import { isCircularPage } from "@/lib/circulars/pageAddress";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 15;

/** A circular page is a rendered A4 page: well under this. */
const MAX_BYTES = 12 * 1024 * 1024;

const gone = (why: string, status = 404) => new Response(why, { status, headers: { "Cache-Control": "no-store", "Content-Type": "text/plain; charset=utf-8" } });

export async function GET(req: Request) {
  if (!pictureRouteAllowed(req.headers)) return refusePicture();
  const u = new URL(req.url).searchParams.get("u") ?? "";
  if (!isCircularPage(u)) return gone("not a circular page");
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 10_000);
  try {
    const r = await fetch(u, { signal: ctl.signal, redirect: "error", cache: "no-store" });
    if (!r.ok) return gone("no picture there", 502);
    if (Number(r.headers.get("content-length") ?? 0) > MAX_BYTES) return gone("picture too large", 502);
    const bytes = new Uint8Array(await r.arrayBuffer());
    if (bytes.length > MAX_BYTES) return gone("picture too large", 502);
    const type = /^image\/(png|jpeg)$/i.test(r.headers.get("content-type") ?? "") ? (r.headers.get("content-type") as string).toLowerCase() : "image/png";
    return new Response(bytes as BodyInit, { headers: { "Content-Type": type, "Content-Length": String(bytes.length), "Cache-Control": "private, max-age=3600", "X-Content-Type-Options": "nosniff" } });
  } catch {
    return gone("could not read the picture", 502);
  } finally {
    clearTimeout(timer);
  }
}
