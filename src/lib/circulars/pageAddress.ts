// src/lib/circulars/pageAddress.ts
//
// THE ADDRESS OF A CIRCULAR'S PAGE PICTURE AS THE BROWSER SEES IT. The pages of a circular are pictures kept in public storage (Vercel Blob), whose addresses anybody who learns them can open and save. So the browser never uses the storage address:
// it asks THIS intranet's route /api/circulars/page?u=<storage address>, which fetches the picture and answers it only to a page that shows it (dsp-shared/pictureGuard), never to an address typed or opened in a new tab.
// This route fetches an address it was given, so it fetches only from the storage host of the intranet's own circular pages (https, a `*.public.blob.vercel-storage.com` host, a path under circulars/ ending .png, .jpg or .jpeg) and nothing else.
// Pure; used by the circular viewer (the picture's address) and by the route (the check).

/** Is this the storage address of a circular's page picture? */
export function isCircularPage(raw: string): boolean {
  try {
    const u = new URL(raw);
    return u.protocol === "https:" && !u.username && !u.password && !u.port && /^[a-z0-9-]+\.public\.blob\.vercel-storage\.com$/i.test(u.hostname) && /^\/circulars\/[^/]+\.(?:png|jpe?g)$/i.test(u.pathname);
  } catch {
    return false;
  }
}

/** What the viewer puts in <img src>: the route's address for a circular page; anything else (a picture of the intranet itself) as it is. */
export const circularPageSrc = (storageUrl: string): string => (isCircularPage(storageUrl) ? `/api/circulars/page?u=${encodeURIComponent(storageUrl)}` : storageUrl);
