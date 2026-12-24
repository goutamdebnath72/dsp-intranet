// Run (from the project root): npx tsx --tsconfig tsconfig.selftest.json src/lib/ui/imageGuard.selftest.ts
// The one rule of the three apps (no picture or icon can be saved, downloaded or printed) is dsp-shared/pictureGuard and dsp-shared/ImageGuard, tested there. Here: the guard mounted in the layout and the proxy (middleware) that refuses a picture
// opened on its own.
import { existsSync, readFileSync } from "node:fs";
import { NextRequest } from "next/server";
import { config, middleware } from "../../middleware";
import { circularPageSrc, isCircularPage } from "../circulars/pageAddress";
import { GET as circularPage } from "../../app/api/circulars/page/route";

let pass = 0, fail = 0;
const ok = (name: string, c: boolean, d = "") => { if (c) pass++; else { fail++; console.log("FAIL", name, d); } };
const layout = readFileSync("src/app/layout.tsx", "utf8");
ok("the root layout mounts the shared guard (dsp-shared/ImageGuard), and the app keeps no copy of it", /import ImageGuard from "dsp-shared\/ImageGuard"/.test(layout) && /<ImageGuard \/>/.test(layout) && !existsSync("src/components/ImageGuard.tsx") && !existsSync("src/lib/ui/imageGuard.ts"));

const call = (path: string, dest?: string) => middleware(new NextRequest(`https://intranet.example${path}`, { headers: dest ? { "sec-fetch-dest": dest } : {} }));
const refused = call("/dsp-history/ks-sen-coke-oven-battery-1959.jpg", "document");
ok("the middleware refuses a public picture opened on its own (403, not cached) and lets a page show it", refused.status === 403 && /no-store/.test(refused.headers.get("cache-control") ?? "") && call("/dsp-history/ks-sen-coke-oven-battery-1959.jpg", "image").headers.get("x-middleware-next") === "1" && call("/Antoine_Leclerc.jpeg", "document").status === 403);
ok("it is set to run only on picture files (not the API, not the build's own files) and on Next's image optimiser, never on pages", config.matcher.length === 2 && config.matcher[1] === "/_next/image" && /\(\?!api\|_next\/static\)/.test(config.matcher[0]) && /jpg\|jpeg\|png\|gif\|webp\|avif/.test(config.matcher[0]) && !/html|js\b|css/.test(config.matcher[0]));
const route = readFileSync("src/app/api/employees/photo/route.ts", "utf8");
ok("the employees' photograph route applies the same rule (403 to a request that opens a picture on its own; the JSON data of a picture, meta=1, is not a picture)", /imageFetchAllowed\(request\.headers\)/.test(route) && /searchParams\.has\("meta"\)/.test(route));

// every API route that serves a picture refuses a request that opens it on its own
const get = (route: (r: Request) => Promise<Response>, url: string, dest?: string) => route(new Request(`https://intranet.example${url}`, { headers: dest ? { "sec-fetch-dest": dest } : {} }));
const BLOB = "https://abc123.public.blob.vercel-storage.com/circulars/page-1.png";
(async () => {
  const typed = await get(circularPage, `/api/circulars/page?u=${encodeURIComponent(BLOB)}`, "document");
  ok("a circular's page picture opened on its own (typed, new tab, frame) is refused (403, not cached)", typed.status === 403 && /no-store/.test(typed.headers.get("cache-control") ?? "") && (await get(circularPage, `/api/circulars/page?u=${encodeURIComponent(BLOB)}`, "iframe")).status === 403);
  ok("shown by a page, an address that is not a circular page is still turned away (404), so the route fetches nothing else", (await get(circularPage, "/api/circulars/page?u=https%3A%2F%2Fevil.example%2Fcirculars%2Fx.png", "image")).status === 404 && (await get(circularPage, "/api/circulars/page", "image")).status === 404);
  ok("only the storage host of the circular pages is fetched: https, *.public.blob.vercel-storage.com, circulars/<name>.png|jpg, no sign-in or port", isCircularPage(BLOB) && isCircularPage(BLOB.replace(".png", ".JPEG")) && !isCircularPage(BLOB.replace("https", "http")) && !isCircularPage("https://user:pw@abc123.public.blob.vercel-storage.com/circulars/p.png") && !isCircularPage("https://abc123.public.blob.vercel-storage.com:8443/circulars/p.png") && !isCircularPage("https://abc123.public.blob.vercel-storage.com/other/p.png") && !isCircularPage("https://abc123.public.blob.vercel-storage.com/circulars/a/b.png") && !isCircularPage("https://blob.vercel-storage.com.evil.example/circulars/p.png") && !isCircularPage("not a url"));
  ok("the viewer shows a circular page through the route and anything else (the intranet's own picture) as it is", circularPageSrc(BLOB) === `/api/circulars/page?u=${encodeURIComponent(BLOB)}` && circularPageSrc("/dsp-history/a.jpg") === "/dsp-history/a.jpg" && /circularPageSrc\(/.test(readFileSync("src/components/CircularViewerLightbox.tsx", "utf8")));
  for (const [what, file] of [["the news thumbnail", "src/app/api/live/thumb/route.ts"], ["the announcement page picture", "src/app/api/announcements/[id]/page/[n]/route.ts"]] as const) {
    const src = readFileSync(file, "utf8");
    ok(`${what} route refuses a navigation (pictureRouteAllowed / refusePicture from dsp-shared) before doing anything`, /from "dsp-shared\/pictureGuard"/.test(src) && /if \(!pictureRouteAllowed\([^)]*\.headers\)\) return refusePicture\(\)/.test(src), file);
  }
  console.log(`imageGuard: ${pass} passed, ${fail} failed`);
  if (fail > 0) process.exit(1);
})();
