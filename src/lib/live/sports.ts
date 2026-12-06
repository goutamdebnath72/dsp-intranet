// src/lib/live/sports.ts
//
// Sports headlines, from the feeds of ESPNcricinfo, The Hindu Sport and BBC Sport. I sort each story by its own words into
//   INDIA          India or an Indian team, player or league is directly in it (the national teams, the IPL, the ISL, the Ranji Trophy, the BCCI ...);
//   WORLD EVENTS   a major world event, with or without India (a World Cup, the Olympics, the Asian or Commonwealth Games, the Champions Trophy, a Grand Slam, Formula 1 ...);
//   OTHER          everything else.
// A story can be both. These are headlines with links to the publisher's page; no free, steady live-score feed exists, and I do not let a card pretend to be one.
// EVERY CARD HAS A PICTURE, by the same rules and the same stage as the news cards (pictureRules.ts, pictureFill.ts): the picture of the feed, else of the story's own page, else the one Bing News has of the same headline; no relevant picture, or a story
// that needs a subscription, and the story is not shown.
import type { DateTime } from "luxon";
import type { PageFacts } from "./pageFacts";
import { applyFacts, lackingPicture, unlooked, type Lacking } from "./pictureRules";
import { mergeFeeds, newestFirst, onePerPicture, parseRss, type FeedItem } from "./rss";
import type { FeedSource } from "./news";

export const SPORTS_SOURCES: FeedSource[] = [
  { name: "ESPNcricinfo", url: "https://www.espncricinfo.com/rss/content/story/feeds/0.xml" },
  { name: "The Hindu Sport", url: "https://www.thehindu.com/sport/feeder/default.rss" },
  { name: "BBC Sport", url: "https://feeds.bbci.co.uk/sport/rss.xml" },
  // The Indian papers' sports sections: the stories of the Indian sports world (the Olympic Association's election, the football federation, the cricket row of the day) are told here and mostly free to read. Checked 6 Dec 2026: each feed carries a picture with every story, and none of the first twelve stories of each is marked as paid (The Hindu marks every story of its sport section as paid, so its stories are left out by my rule).
  { name: "The Indian Express", url: "https://indianexpress.com/section/sports/feed/" },
  { name: "Times of India Sports", url: "https://timesofindia.indiatimes.com/rssfeeds/4719148.cms" },
  { name: "Hindustan Times Sports", url: "https://www.hindustantimes.com/feeds/rss/sports/rssfeed.xml" },
  // The papers that tell the controversies and the celebrity stories of the sporting world (a footballer's retirement and the row with his coach, a sports legend and a society event): News18 and Firstpost, both free, both with a picture on every story.
  { name: "News18 Sports", url: "https://www.news18.com/commonfeeds/v1/eng/rss/sports.xml" },
  { name: "Firstpost Sports", url: "https://www.firstpost.com/commonfeeds/v1/mfp/rss/sports.xml" },
];

const INDIA = /\b(india|indian|indians|team india|men in blue|women in blue|bcci|ipl|wpl|isl|ranji|duleep|bharat|kohli|rohit sharma|bumrah|dhoni|gill|pant|jadeja|ashwin|hardik|surya|sindhu|neeraj chopra|chopra|mary kom|chhetri|gukesh|praggnanandhaa|vinesh|manu bhaker|sachin|harmanpreet|mandhana)\b/i;
const WORLD = /\b(world cup|olympic|olympics|asian games|commonwealth games|champions trophy|asia cup|world championship|world championships|world test championship|grand slam|wimbledon|us open|french open|roland garros|australian open|formula 1|f1|euros?|copa america|fifa|uefa|nations league|davis cup|t20 world|ashes|diamond league)\b/i;

export type SportsGroup = "india" | "world" | "other";

export function classify(item: Pick<FeedItem, "title" | "summary">): SportsGroup[] {
  const text = `${item.title} ${item.summary}`;
  const g: SportsGroup[] = [];
  if (INDIA.test(text)) g.push("india");
  if (WORLD.test(text)) g.push("world");
  if (!g.length) g.push("other");
  return g;
}

export interface SportsItem extends FeedItem {
  groups: SportsGroup[];
}

export interface SportsData {
  /** True when every picture of the list has been looked at and is not a logo (the route sets it; a saved copy without it is not taken). */
  verified?: true;
  items: SportsItem[];
  used: string[];
  failed: string[];
}

/** How many stories the list keeps (each tab is a filter of it). */
export const SPORTS_LIMIT = 40;
/** How many stories are looked at to fill the list when some of them have no picture: the merge is made this wide, and the rules cut it to SPORTS_LIMIT. */
const POOL = 200;

/**
 * The merged stories of the feeds that answered (a null text is one that did not): the feeds' own order of importance, a paper at a time, so that no one paper fills the list.
 * With `facts`, a copy of a story that its paper marks as paid is left out BEFORE the papers are merged: the same story told by a free paper then stands on that paper's copy (otherwise the paid copy could stand for the whole story and take it out of the list).
 */
function poolOf(texts: Array<string | null>, now: DateTime, limit: number, facts?: ReadonlyMap<string, PageFacts>): { pool: FeedItem[]; used: string[]; failed: string[] } {
  const feeds: FeedItem[][] = [];
  const used: string[] = [], failed: string[] = [];
  SPORTS_SOURCES.forEach((s, i) => {
    const items = texts[i] ? parseRss(texts[i] as string, s.name) : [];
    if (items.length) { feeds.push(items.filter((it) => !facts?.get(it.link)?.paid)); used.push(s.name); } else failed.push(s.name);
  });
  if (!feeds.length) throw new Error("None of the sports feeds answered.");
  return { pool: mergeFeeds(feeds, limit, now, 48), used, failed };
}

/**
 * The list. With `facts` (what the stories' own pages said, and what Bing found: pictureFill.ts) the rules apply: a story with no usable picture, or marked as paid, is left out. I CHOOSE the stories that most papers carry first (then a paper at a time) and SHOW them by time, the latest at the top:
 * every tab (India, World events, All sports) is a filter of this one list, so each is in time order too. Without `facts` (a test, or a caller that wants the plain list) the list is as the feeds gave it.
 */
export function buildSports(texts: Array<string | null>, now: DateTime, limit = SPORTS_LIMIT, facts?: ReadonlyMap<string, PageFacts>): SportsData {
  const { pool, used, failed } = poolOf(texts, now, facts ? POOL : limit, facts);
  // the stories that most papers carry come first (the election of the Olympic Association's president, the row of the day): the sort keeps the papers' round-robin order among stories carried by the same number of papers
  const chosen = facts ? [...onePerPicture(applyFacts(pool, facts))].sort((a, b) => (b.also?.length ?? 0) - (a.also?.length ?? 0)).slice(0, limit) : pool;
  return { items: newestFirst(chosen, (i) => i.publishedAt).map((i) => ({ ...i, groups: classify(i) })), used, failed };
}

/** The stories whose pages are still to be read (for the picture and the paywall mark), `n` at a time, in the order of the list. */
export function sportsLinks(texts: Array<string | null>, now: DateTime, facts: ReadonlyMap<string, PageFacts>, n = 30): string[] {
  try { return unlooked(poolOf(texts, now, POOL, facts).pool, facts, n); } catch { return []; }
}

/** The stories that still have no picture after their pages were read: their headlines are searched at Bing News (pictureFill.ts). */
export function sportsLacking(texts: Array<string | null>, now: DateTime, facts: ReadonlyMap<string, PageFacts>, searched: ReadonlySet<string>, n = 36): Lacking[] {
  try { return lackingPicture(poolOf(texts, now, POOL, facts).pool, facts, n, searched); } catch { return []; }
}

/** Is this a sports answer that may be taken from the database and shown? The shape written, every picture looked at (`verified`), and every story with a picture (a copy saved before the pictures came is not taken: the list is made again). */
export function looksLikeSportsAnswer(x: unknown): x is SportsData {
  const d = x as SportsData | null;
  if (!d || typeof d !== "object" || d.verified !== true || !Array.isArray(d.items) || !d.items.length || !Array.isArray(d.used) || !Array.isArray(d.failed)) return false;
  return d.items.every((i) => !!i && typeof i.title === "string" && !!i.title && typeof i.link === "string" && /^https?:\/\//i.test(i.link) && typeof i.source === "string" && typeof i.image === "string" && /^https:\/\//i.test(i.image) && Array.isArray(i.groups));
}
