// src/lib/live/pictureRules.ts
//
// THE RULES OF THE PICTURE AND THE PAYWALL, for every list of stories that has cards with a picture (the news tabs and the sports list). Written once, here; news.ts and sports.ts both use it.
//   applyFacts      what the rules leave of a list: a story the paper marks as paid goes, a story with no usable picture goes;
//   unlooked        the stories whose pages are still to be read (for the picture and the paywall mark: pageFacts.ts);
//   lackingPicture  the stories that still have no picture after their pages were read, for the search of their headline at Bing News (bingImages.ts pictureByHeadline), each story once however many papers told it.
// The loop that uses them (read the pages, ask Bing, look at the pictures) is pictureFill.ts.
import { DateTime } from "luxon";
import type { PageFacts } from "./pageFacts";
import { isReadableArticle, usableImage } from "./thumb";
import { sameStory, titleKey, type FeedItem } from "./rss";

/**
 * MY TWO RULES FOR WHAT A CARD MAY SHOW, WITHOUT EXCEPTION, IN EVERY TAB (the Steel tab and the priority news too). (1) A story with no picture is not shown. (2) A story that needs a subscription is not shown.
 * Both are decided from the story's own page (src/lib/live/pageFacts.ts). The picture is looked for in this order: the feed's own; the paper's own page; a story of the same headline in the picture helpers' feeds; and, for a story still without one, Bing News searched
 * for that very headline (pictureByHeadline), accepted only when an item has the SAME headline, so that the picture is relevant or there is none. No picture after all of that: the story is discarded.
 */
export const PICTURE_REQUIRED = true;
export const PAID_STORIES_SHOWN = false;

/** What my rules leave of a list: a story the paper marks as paid goes; a story with no picture goes (a priority story too); a story that has not been looked at keeps what its feed gave. */
export function applyFacts<T extends FeedItem>(items: T[], facts: ReadonlyMap<string, PageFacts> | undefined, opts: { requirePicture: boolean } = { requirePicture: PICTURE_REQUIRED }): T[] {
  // no facts at all (the pages were not asked: a test, or a caller that wants the plain list): the list as it is
  if (!facts) return items;
  return items.flatMap((it) => {
    const f = facts?.get(it.link);
    if (!PAID_STORIES_SHOWN && f?.paid) return [];
    // the picture of the feed, or else the one on the story's own page: whichever can become a thumbnail (a 17 MB animated GIF cannot)
    const image = [it.image, f?.image].find((x): x is string => !!x && usableImage(x));
    if (!image && opts.requirePicture) return [];
    return [image ? (image !== it.image ? { ...it, image } : it) : ((): T => { const { image: _drop, ...rest } = it; return rest as T; })()];
  });
}

/** The stories to look at next, in the order of the tab (what has been looked at is left out), at most `n`: only those of papers whose pages are read. */
export const unlooked = (items: FeedItem[], facts: ReadonlyMap<string, PageFacts> | undefined, n: number): string[] => items.map((i) => i.link).filter((l, i, a) => isReadableArticle(l) && !facts?.has(l) && a.indexOf(l) === i).slice(0, n);

/** A story that still needs a picture: its headline and link, and the links of its other reports (the same story from other papers), which share the picture that is found. */
export interface Lacking { title: string; link: string; same: string[] }

/**
 * THE STORIES OF A POOL THAT STILL HAVE NO PICTURE, in the order of the pool, at most `n`, each story once: the ones whose paper gave none, whose own page (when it can be read, and has been) gave none, and that no picture helper's feed knows
 * (those are attached to the pool before it is given here). A story whose page has not been looked at yet is not here (its page may give the picture), nor a paid one, nor one already searched for in this build (`searched`).
 */
export function lackingPicture(pool: FeedItem[], facts: ReadonlyMap<string, PageFacts>, n = 24, searched: ReadonlySet<string> = new Set()): Lacking[] {
  // THE SAME STORY FROM MANY PAPERS is searched ONCE (the Steel pool has one story in fifteen papers): `same` holds the links of its other reports, which share what is found
  const groups: Array<{ head: FeedItem; same: string[] }> = [];
  for (const it of pool) {
    const g = groups.find((x) => titleKey(x.head.title) === titleKey(it.title) || sameStory(x.head.title, it.title));
    if (g) g.same.push(it.link); else groups.push({ head: it, same: [] });
  }
  const out: Lacking[] = [];
  for (const { head: it, same } of groups) {
    const f = facts.get(it.link);
    if (f?.paid) continue;
    if ([it.image, f?.image].some((x) => !!x && usableImage(x))) continue;
    // a page that can be read and has not been read yet will say for itself
    if (isReadableArticle(it.link) && !f) continue;
    // a story already searched for in this build is not asked again (what was found is in `facts`)
    if (searched.has(it.link)) continue;
    out.push({ title: it.title, link: it.link, same });
    if (out.length >= n) break;
  }
  return out;
}
