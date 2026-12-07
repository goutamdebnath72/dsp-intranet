// src/lib/live/sports.ts
//
// Sports headlines, from the feeds of eight papers (SPORTS_SOURCES). Every story is told into ONE of two kinds, so that no story stands in two tabs. Whether India is in it is decided in layers (indianSport.ts): the words of its headline and summary (a wide list of Indian bodies, places, competitions and players), then what its own page says (description, opening paragraphs, keywords), so a story that names a player nobody has listed is still found:
//   INDIA   India or an Indian team, player, league or body is directly in it (the national teams, the IPL, the ISL, the Ranji Trophy, the BCCI, the Olympic Association ... and a World Cup in which India plays);
//   WORLD   (the International tab) everything else, the rest of the sporting world (a World Cup or a Grand Slam without India, the Olympics, a footballer's retirement ...).
// The card has just these two tabs, India and International. These are headlines with links to the publisher's page; no free, steady live-score feed exists, and I do not let a card pretend to be one.
// EVERY CARD HAS A PICTURE, by the same rules and the same stage as the news cards (pictureRules.ts, pictureFill.ts): the picture of the feed, else of the story's own page, else the one Bing News has of the same headline; no relevant picture, or a story
// that needs a subscription, and the story is not shown.
import type { DateTime } from "luxon";
import { INDIA, isIndian } from "./indianSport";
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


/** Everyday words of the game that look like a controversy or a death and are neither ("third win in a row", "death overs", "slams a century", "dead rubber"): taken out before the words are read. */
const GAME_TALK = /\b(?:grand slams?|slam dunks?|in a row|on the row|death (?:overs?|bowl\w*|stage)|dead (?:rubber|heat|ball)|(?:slams?|blasts?|smashe?s|hammers?) (?:a |an |his |her |the |their |\d+ )?(?:century|ton|hundred|fifty|half|sixes?|boundar\w*|double|maiden|hat-?trick|goals?|brace|winner|record|\d+)\w*|rip(?:s|ped)? through|batting collapse|collapse[sd]?|storm(?:s|ed)? (?:to|into|past))\b/gi;

/** A CONTROVERSY of sport: a row, someone slammed, banned, suspended, sacked, under pressure to quit; doping, a scandal, an allegation, a protest, a resignation. */
const CONTROVERSY = /\b(controvers\w*|row|rows|rift|feud|slams?|slammed|lash(?:es|ed|ing)? out|hits? back|blasts?|blasted|backlash|outrage|furious|fumes?|ban(?:s|ned)?|suspend(?:s|ed)?|suspension|doping|doped|dope test|scandal|allegations?|alleged|accus\w*|probe|inquiry|investigat\w*|protests?|boycott\w*|resign\w*|sacked|sacks|axed|snub\w*|criticis\w*|criticiz\w*|abuse[sd]?|racis\w*|apolog\w*|walk(?:s|ed)? out|no-confidence|under pressure to (?:resign|quit|step down)|pressure mounts on|quits?|quitting|u-turn|fiasco|bribe\w*|corruption|harass\w*|arrest\w*|fir|(?:high|supreme) court|court (?:case|order|verdict|hearing)|acquit\w*|embarrass\w*|humiliat\w*|insult\w*|below the belt|stripped|disqualif\w*|cheat\w*|match-fixing|spot-fixing|dispute\w*|crisis|war of words|jibe|takes? a dig|dig at)\b/i;
/** The DEATH of a sports person, or a grave scare: dies, passes away, the demise, the funeral, tributes pour in; taken to hospital, critical condition. */
const DEMISE = /\b(dies|died|death|passes? away|passed away|demise|is no more|funeral|last rites|cremat\w*|mourn\w*|condolences?|obituary|tributes? (?:pour|flow)|pays? tribute|breathed his last|breathed her last|hospitali[sz]ed|admitted to (?:the )?hospital|critical condition|icu|cardiac|heart attack|blood clot|life support)\b/i;

/**
 * HOW IMPORTANT A STORY IS FOR THE LIST, the lower the first: 0 a controversy or a death in Indian sport, 1 a controversy or a death in the sport of the world, 2 any other story of India, 3 any other story. Every kind of sports news is welcome;
 * these are the ones people talk about, so they come first, India before the world.
 */
export function priorityOf(item: Pick<FeedItem, "title" | "summary">, pageSaysIndia?: boolean): 0 | 1 | 2 | 3 {
  const text = `${item.title} ${item.summary}`;
  const india = isIndian(item, pageSaysIndia);
  // the headline decides a controversy; a death or a scare may be told in the first lines as well. Everyday words of the game are taken out first.
  const title = item.title.replace(GAME_TALK, " "), body = text.replace(GAME_TALK, " ");
  const talked = CONTROVERSY.test(title) || DEMISE.test(body);
  return talked ? (india ? 0 : 1) : india ? 2 : 3;
}

/** The kind of a story: "india" (India is in it) or "world" (the rest). Never both: a story belongs to one tab (India, or International for the rest of the world). */
export type SportsGroup = "india" | "world";

export function classify(item: Pick<FeedItem, "title" | "summary">, pageSaysIndia?: boolean): SportsGroup[] {
  return [isIndian(item, pageSaysIndia) ? "india" : "world"];
}

/** The tab of a story, from its groups. A copy saved before the tabs were made exclusive (it may say "india" and "world" together, or "other") is read the same way: India when India is in it, else World. */
export function kindOf(item: { groups: readonly string[] }): SportsGroup {
  return item.groups.includes("india") ? "india" : "world";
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

/** The papers named under the card, each with its own sports page (a link to the publisher). */
export const SPORTS_SOURCE_LINKS = [
  { name: "ESPNcricinfo", url: "https://www.espncricinfo.com/" },
  { name: "The Hindu Sport", url: "https://www.thehindu.com/sport/" },
  { name: "BBC Sport", url: "https://www.bbc.com/sport" },
  { name: "The Indian Express", url: "https://indianexpress.com/section/sports/" },
  { name: "Times of India Sports", url: "https://timesofindia.indiatimes.com/sports" },
  { name: "Hindustan Times Sports", url: "https://www.hindustantimes.com/sports" },
  { name: "News18 Sports", url: "https://www.news18.com/sports/" },
  { name: "Firstpost Sports", url: "https://www.firstpost.com/sports" },
] as const;

/** A list saved in the database or served in its place must have at least this many stories: a build that ran out of time (a handful of stories) is shown for the moment but never saved over a good list. */
export const SPORTS_MIN_SAVED = 10;

/** How many stories each tab keeps at most (India, and International): a cap for the size of the page and the work of looking at the pictures, not a number the papers fix. The list is what the last 48 hours gave, up to this many in each kind, so the two tabs together hold up to twice this. */
export const SPORTS_LIMIT = 30;
/** How many stories are looked at to fill the list when some of them have no picture: the merge is made this wide, and the rules cut it to SPORTS_LIMIT. */
const POOL = 200;

/** The share of the list kept for each kind of story: about half for the controversies and deaths (India's first), a quarter for the other Indian stories, the rest for everything else. Every kind of sports news is welcome; the talked-about ones lead, but they must not push every result out. */
export const SHARE = { talked: 0.55, india: 0.25 } as const;

/**
 * Takes `limit` stories from a list already in order of importance: each kind up to its share, and the room a kind does not use (a quiet day for controversies) goes on to the next, so the list is full whenever the papers have enough stories.
 * The stories keep the order they came in.
 */
export function withRoomForAll<T extends FeedItem>(sorted: T[], limit: number, tierOf: (i: T) => number = (i) => priorityOf(i)): T[] {
  const room = [Math.ceil(limit * SHARE.talked), Math.ceil(limit * SHARE.india)];
  const take = new Set<T>();
  const kinds: T[][] = [sorted.filter((i) => tierOf(i) <= 1), sorted.filter((i) => tierOf(i) === 2), sorted.filter((i) => tierOf(i) === 3)];
  kinds.forEach((k, n) => { for (const i of k.slice(0, n < 2 ? room[n] : limit)) if (take.size < limit) take.add(i); });
  for (const i of sorted) if (take.size < limit) take.add(i); // what a kind did not use
  return sorted.filter((i) => take.has(i));
}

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
 * The list. With `facts` (what the stories' own pages said, and what Bing found: pictureFill.ts) the rules apply: a story with no usable picture, or marked as paid, is left out. I CHOOSE the controversies and deaths first (India's, then the world's), then the stories that most papers carry (then a paper at a time), and SHOW them in that order of importance (priorityOf), the latest first within each:
 * each tab (India, International) is a filter of this one list, so each is in the same order too; the two never share a story. Without `facts` (a test, or a caller that wants the plain list) the list is as the feeds gave it.
 */
export function buildSports(texts: Array<string | null>, now: DateTime, limit = SPORTS_LIMIT, facts?: ReadonlyMap<string, PageFacts>): SportsData {
  const { pool, used, failed } = poolOf(texts, now, facts ? POOL : limit * 2, facts);
  // India's or not: the words of the story and, where its page was read, what the page says (indianSport.ts); the same answer for the tab, the order and the room
  const saysIndia = (i: FeedItem) => !!facts?.get(i.link)?.indian;
  const tier = (i: FeedItem) => priorityOf(i, saysIndia(i));
  const kind = (i: FeedItem) => kindOf({ groups: classify(i, saysIndia(i)) });
  // the stories that most papers carry come first (the election of the Olympic Association's president, the row of the day): the sort keeps the papers' round-robin order among stories carried by the same number of papers
  const ranked = facts ? [...onePerPicture(applyFacts(pool, facts))].sort((a, b) => tier(a) - tier(b) || (b.also?.length ?? 0) - (a.also?.length ?? 0)) : pool;
  // each kind (India, International) keeps up to `limit` stories, with room in it for the controversies and the ordinary results alike
  const chosen = facts ? [...withRoomForAll(ranked.filter((i) => kind(i) === "india"), limit, tier), ...withRoomForAll(ranked.filter((i) => kind(i) === "world"), limit, tier)] : pool;
  // shown: the controversies and deaths of Indian sport first, then those of the world, then the other Indian stories, then the rest; the latest first within each
  const shown = [0, 1, 2, 3].flatMap((t) => newestFirst(chosen.filter((i) => tier(i) === t), (i) => i.publishedAt));
  return { items: shown.map((i) => ({ ...i, groups: classify(i, saysIndia(i)) })), used, failed };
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
  if (!d || typeof d !== "object" || d.verified !== true || !Array.isArray(d.items) || d.items.length < SPORTS_MIN_SAVED || !Array.isArray(d.used) || !Array.isArray(d.failed)) return false;
  return d.items.every((i) => !!i && typeof i.title === "string" && !!i.title && typeof i.link === "string" && /^https?:\/\//i.test(i.link) && typeof i.source === "string" && typeof i.image === "string" && /^https:\/\//i.test(i.image) && Array.isArray(i.groups));
}
