// src/lib/live/pictureFill.ts
//
// THE PICTURE STAGE OF A LIST OF STORIES, written once for every list whose cards carry a picture (the news tabs: app/api/live/news/route.ts; the sports list: app/api/live/sports/route.ts).
// A story is shown only with a picture that is relevant to it and only when it is free to read (pictureRules.ts). To find the picture the stage tries, in this order, until the time given to it is spent:
//   1. the picture the feed itself gives;
//   2. the picture on the story's OWN page (og:image), read at the same time as the paywall mark (pageFacts.ts resolveFacts), for the papers whose pages answer an ordinary request;
//   3. SECOND SOURCE: the same headline searched at Bing News (bingImages.ts pictureByHeadline), whose picture is taken only from an item with the SAME headline, so the picture is relevant or there is none (this is the way round a paper that does not let its picture or page be read);
//   4. every picture that is left is LOOKED AT (photoHash.ts rejectLogos): a paper's logo, or a flat graphic, is no picture, and a story whose picture could not be looked at in time is not shown.
// A story with no picture after all of that is DISCARDED, whatever it is. The caller supplies what is specific to its list: how to make the list from what is known so far (`make`), which stories' pages are still to be read (`more`) and which stories still lack a picture (`lacking`).
import { getText } from "./http";
import { pictureByHeadline } from "./bingImages";
import { isInspected, rejectLogos } from "./photoHash";
import { resolveFacts, type PageFacts } from "./pageFacts";
import type { Lacking } from "./pictureRules";
import type { FeedItem } from "./rss";

/** How many rounds of "read the pages, ask Bing" a list may take to fill itself, and how long all of it may take. */
export const MAX_ROUNDS = 3;
export const FILL_BUDGET_MS = 4000;

export interface PictureFillOptions<T extends { items: FeedItem[] }> {
  /** The number of stories the list should have: the rounds stop when it has them. */
  want: number;
  /** The links of the stories whose pages are still to be read (those already read are in `facts`): the stage reads them in rounds, as many as the list needs. */
  more: () => string[];
  /** The stories that still have no picture (pictureRules.ts lackingPicture), for the search at Bing. */
  lacking: () => Lacking[];
  /** Makes the list from what is known now (`facts`): it applies the rules (applyFacts). */
  make: () => T;
  /** What has been learned of the stories' pages (and of Bing's pictures) in this build: filled by the stage. Pass the same map in every call of one build. */
  facts: Map<string, PageFacts>;
  /** The stories whose headline has been searched for in this build: filled by the stage. */
  searched: Set<string>;
  /** Keeps a background job alive after the response has gone (on the host). */
  keep: (job: Promise<unknown>) => void;
  budgetMs?: number;
}

/** Asks Bing News for the pictures of these headlines, all together; the answer waits at most `ms` for them. What is found is put with the story's page facts (and its other reports'). A search not finished in time goes on after the answer (it is kept, and a list that came out short is rebuilt soon). */
export async function findPictures(asked: Lacking[], ms: number, o: Pick<PictureFillOptions<{ items: FeedItem[] }>, "facts" | "searched" | "keep">): Promise<void> {
  if (!asked.length) return;
  const reader = (u: string) => getText(u, { timeoutMs: 6000 }).catch(() => null);
  const jobs = Promise.allSettled(asked.map(async (a) => {
    const image = await pictureByHeadline(a.title, reader);
    o.searched.add(a.link);
    for (const link of [a.link, ...a.same]) {
      const had = o.facts.get(link);
      o.facts.set(link, { image: image ?? had?.image ?? null, paid: had?.paid ?? false, read: had?.read ?? false });
    }
  }));
  o.keep(jobs);
  let timer: ReturnType<typeof setTimeout> | undefined;
  await Promise.race([jobs, new Promise((resolve) => { timer = setTimeout(resolve, ms); })]);
  clearTimeout(timer);
}

/**
 * Fills a list with pictures by the steps above and gives it back with only the stories whose picture has been looked at. Looks at the stories' pages, 30 at a time as `more` gives them, as many rounds as the list needs to fill itself (the pages already read are kept
 * by pageFacts, so a rebuild reads only what is new). A story still without a picture after its page has been looked at gets the second source (Bing News).
 */
export async function fillWithPictures<T extends { items: FeedItem[] }>(o: PictureFillOptions<T>): Promise<T> {
  const until = Date.now() + (o.budgetMs ?? FILL_BUDGET_MS);
  let data: T | null = null;
  for (let round = 0; round < MAX_ROUNDS; round++) {
    const links = o.more();
    // the pages are read and, at the same time, the headlines of the stories whose pages cannot be read (lacking leaves out the readable ones not yet looked at) are searched at Bing
    const [got] = await Promise.all([
      links.length ? resolveFacts(links, { deadlineMs: Math.max(800, Math.min(3500, until - Date.now())) }) : Promise.resolve(new Map<string, PageFacts>()),
      findPictures(o.lacking(), Math.max(600, until - Date.now()), o),
    ]);
    for (const [k, v] of got) o.facts.set(k, v);
    // then those whose pages were read and gave no picture
    const asked = o.lacking();
    if (asked.length && Date.now() < until) await findPictures(asked, Math.max(600, until - Date.now()), o);
    data = o.make();
    if ((!links.length && !asked.length) || data.items.length >= o.want || Date.now() >= until) break;
  }
  data = data ?? o.make();
  // NO RELEVANT PICTURE, NO STORY: a picture that is a logo (a paper's own, given by an image search for a story it has no picture of) is rejected, and the list is made again without those stories.
  // EVERY PICTURE SHOWN HAS BEEN LOOKED AT: the pictures of the list are looked at (4 s at most); a logo is rejected and the list made again without its story (twice); a story whose picture could not be looked at in time is NOT shown (a logo
  // must never get through because the check was late), and the list, short for it, is made again soon, when the pictures looked at are remembered.
  for (let pass = 0; pass < 3 && (await rejectLogos(data.items.map((i) => i.image), 4000)) > 0; pass++) data = o.make();
  // The pictures not looked at in time (a slow picture server, a cold start): look again while the list is short. What was looked at is remembered, so each pass gets further; the second chance is bounded (two more passes of 4 s).
  const seen = (d: T) => d.items.filter((i) => isInspected(i.image)).length;
  for (let again = 0; again < 2 && seen(data) < Math.ceil(o.want / 2) && data.items.some((i) => !isInspected(i.image)); again++) {
    if ((await rejectLogos(data.items.map((i) => i.image), 4000)) > 0) data = o.make();
  }
  return { ...data, items: data.items.filter((i) => isInspected(i.image)) };
}
