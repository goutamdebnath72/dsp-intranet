// src/app/api/live/sports/route.ts
//
// Sports headlines (India's own, and the world's big events) from ESPNcricinfo, The Hindu Sport and BBC Sport (src/lib/live/sports.ts). I read nothing from the caller.
// EVERY STORY HAS A PICTURE AND IS FREE TO READ, by the very rules and stage of the news tabs (src/lib/live/pictureRules.ts and pictureFill.ts): the picture of the feed, else the one on the story's own page, else the picture Bing News has of the same headline (the
// second source, when a paper does not give or let its picture be read); a story with no relevant picture, or that its paper marks as needing a subscription, is left out. The list is kept five minutes (two when it came out short of stories),
// an older one is served at once while the next is made, and the finished list is saved in the database, so the first visitor after a restart is answered at once too.
import { after } from "next/server";
import { DateTime } from "luxon";
import { getText } from "@/lib/live/http";
import { liveRoute } from "@/lib/live/envelope";
import { dropSamePhoto } from "@/lib/live/photoHash";
import type { PageFacts } from "@/lib/live/pageFacts";
import { fillWithPictures } from "@/lib/live/pictureFill";
import { savedAnswers } from "@/lib/live/savedAnswers";
import { SPORTS_LIMIT, SPORTS_SOURCES, buildSports, looksLikeSportsAnswer, sportsLacking, sportsLinks, type SportsData } from "@/lib/live/sports";

export const dynamic = "force-dynamic";
export const maxDuration = 25;

const FRESH_MS = 5 * 60 * 1000;
/** A list that came out short (the time ran out before enough pictures were found; what was found is kept, so the next build gets further). */
const SHORT_MS = 2 * 60 * 1000;
const LOOK_AT = 30;

/** Keeps a background job alive after the response has gone (on the host); outside a page load (a test) the job just runs. */
const keep = (job: Promise<unknown>) => { try { after(() => job); } catch { /* nothing to keep it for */ } };

export async function GET() {
  return liveRoute<SportsData>({
    key: "sports",
    ttlMs: (kept) => (kept.items.length < Math.ceil(SPORTS_LIMIT / 2) ? SHORT_MS : FRESH_MS),
    persist: { store: savedAnswers, check: looksLikeSportsAnswer, seed: true },
    swr: { schedule: keep, cacheMs: 60 * 1000 },
    source: SPORTS_SOURCES.map((s) => s.name).join(", "),
    sourceUrl: "https://www.espncricinfo.com/",
    sourceLinks: [{ name: "ESPNcricinfo", url: "https://www.espncricinfo.com/" }, { name: "The Hindu Sport", url: "https://www.thehindu.com/sport/" }, { name: "BBC Sport", url: "https://www.bbc.com/sport" }],
    load: async () => {
      const texts = await Promise.all(SPORTS_SOURCES.map((s) => getText(s.url, { timeoutMs: 7000 }).catch(() => null)));
      const now = DateTime.now();
      const facts = new Map<string, PageFacts>();
      const searched = new Set<string>();
      const data = await fillWithPictures({
        want: SPORTS_LIMIT,
        more: () => sportsLinks(texts, now, facts, LOOK_AT),
        lacking: () => sportsLacking(texts, now, facts, searched),
        make: () => buildSports(texts, now, SPORTS_LIMIT, facts),
        facts,
        searched,
        keep,
      });
      // one photograph, one story: two papers' copies of the same picture under stories of the same words are joined
      return { ...data, verified: true as const, items: await dropSamePhoto(data.items) };
    },
  });
}
