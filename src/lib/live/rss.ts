// src/lib/live/rss.ts
//
// Headlines from the news sites' own RSS feeds (the feeds they publish for exactly this use): a headline, where it came from, when, and the link to the story, which the card opens in a new tab.
// I take only the headline and the link, never the story: the reader goes to the publisher for it. This file is pure: the feed's text in, the items out (tested on saved slices of real feeds).
import { DateTime } from "luxon";

export interface FeedItem {
  title: string;
  /** An http(s) link to the story, nothing else; I drop a "javascript:" or "data:" link. */
  link: string;
  /** ISO time, or "" when the feed gave none that could be read. */
  publishedAt: string;
  /** The publisher, from the feed or, for an aggregator, the name after the last " - " of the headline. */
  source: string;
  /** The feed's own short description, tags removed. I use it only to sort sports stories and never show it. */
  summary: string;
  /** The other papers that carried the same story (the merge shows it once; these are the papers other than the one whose headline is shown). */
  also?: string[];
  /** The story's own identity, which stays the same while papers add to it: the link of the first report. I key a card by it, so that a development rolls the card instead of adding a new one. */
  id?: string;
  /** When, and by which paper, the story was first reported (the headline shown is the latest one; these say where it began). */
  firstAt?: string;
  firstSource?: string;
  /** The desk of the feed the item came from (a section of a paper: "sports", "metro"), set by the source; a story takes the desk of the paper of highest priority that carried it. */
  desk?: string;
  /** The rank of the story's desk on a curated tab (the Bengali one): 1 is the most important. The curation sets it, never a feed, and I never show it on a card. */
  tier?: number;
  /** Set when the story is PRIORITY news: the death of a renowned person or a big accident (the three language tabs), or a record of the market, gold, silver or the rupee (the Business tab). Such stories stand first, with a chip saying which and where (src/lib/live/priority.ts). */
  flag?: { kind: "demise" | "accident" | "massacre" | "record" | "visit"; scope: "wb" | "india" | "world" };
  /** The picture the feed gives for the story (an https address, nothing else), shown as a small thumbnail through the resizing route (src/app/api/live/thumb). Many feeds have none (the Google News searches never do): then the card shows a tile with the paper's initial. */
  image?: string;
  /** A short label the card shows as a chip ("World event" on the sports list); set by the list that knows it, never by a feed. */
  tag?: string;
}

const NAMED: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“", hellip: "…", ndash: "–", mdash: "—" };

export function decodeEntities(s: string): string {
  return s
    .replace(/&#x([0-9a-f]{1,6});/gi, (_m, h: string) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d{1,7});/g, (_m, d: string) => String.fromCodePoint(Number(d)))
    .replace(/&([a-z]+);/gi, (m, n: string) => NAMED[n.toLowerCase()] ?? m);
}

/** Returns the text of a tag: CDATA unwrapped, markup removed, entities decoded, white space collapsed. */
function field(block: string, tag: string): string {
  const m = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, "i").exec(block);
  if (!m) return "";
  let v = m[1].trim();
  const cdata = /^<!\[CDATA\[([\s\S]*?)\]\]>$/.exec(v);
  v = cdata ? cdata[1] : v;
  v = decodeEntities(v.replace(/<[^>]+>/g, " ")).replace(/<[^>]+>/g, " ");
  return v.replace(/\s+/g, " ").trim();
}

export function parseDate(s: string): string {
  const t = s.trim();
  if (!t) return "";
  const d = DateTime.fromRFC2822(t, { setZone: true });
  if (d.isValid) return d.toUTC().toISO() ?? "";
  const iso = DateTime.fromISO(t, { setZone: true });
  return iso.isValid ? (iso.toUTC().toISO() ?? "") : "";
}

export function safeLink(raw: string): string {
  try {
    const u = new URL(raw.trim());
    return u.protocol === "http:" || u.protocol === "https:" ? u.toString() : "";
  } catch {
    return "";
  }
}

/** An https address that may be a picture, from an attribute's text (entities decoded); "" for anything else (http, a data: URL, a script, a relative address). */
export function imageAddress(raw: string): string {
  const u = safeLink(decodeEntities(raw.trim()));
  return u.startsWith("https://") && u.length <= 600 ? u : "";
}

/**
 * The picture a feed gives for an item, or "". In this order: a media:thumbnail (the smallest, when the feed gives one), a media:content that is an image, an enclosure that is an image, the first <img> in the item's text. The feeds differ:
 * The Times of India and The Economic Times use enclosure; the Indian Express and Sangbad Pratidin a media:thumbnail; The Hindu, Hindustan Times, Mint, NDTV, Bhaskar and WSJ a media:content; BBC a media:thumbnail; Jagran, Amar Ujala and
 * every Google News search give none. A video or audio media:content is not a picture.
 */
export function imageOf(block: string): string {
  const attr = (a: string) => (t: string) => new RegExp(`\\s${a}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, "i").exec(t)?.slice(1).find((x) => x !== undefined) ?? "";
  const url = attr("url"), medium = attr("medium"), type = attr("type");
  for (const m of block.matchAll(/<media:thumbnail\b[^>]*>/gi)) { const a = imageAddress(url(m[0])); if (a) return a; }
  for (const m of block.matchAll(/<media:content\b[^>]*>/gi)) {
    const t = m[0], k = medium(t), ty = type(t);
    if ((k && k !== "image") || (ty && !/^image\//i.test(ty))) continue;
    const a = imageAddress(url(t));
    if (a && (k === "image" || /^image\//i.test(ty) || /\.(?:jpe?g|png|webp|gif|avif)(?:[?#]|$)|\.cms\b|\/im-\d+/i.test(a))) return a;
  }
  for (const m of block.matchAll(/<enclosure\b[^>]*>/gi)) {
    const t = m[0];
    if (!/^image\//i.test(type(t))) continue;
    const a = imageAddress(url(t));
    if (a) return a;
  }
  const img = /<img\b[^>]*?\ssrc\s*=\s*(?:"([^"]*)"|'([^']*)')|&lt;img\b[^&]*?\ssrc\s*=\s*(?:&quot;|")([^"&]*)/i.exec(block);
  return img ? imageAddress(img[1] ?? img[2] ?? img[3] ?? "") : "";
}

/** Returns the items of an RSS 2.0 feed. `defaultSource` names the publisher when the item does not; with `splitSource`, a trailing " - Publisher" is moved out of the headline (Google News). */
export function parseRss(xml: string, defaultSource: string, splitSource = false): FeedItem[] {
  const out: FeedItem[] = [];
  for (const m of xml.matchAll(/<item[\s>][\s\S]*?<\/item>/gi)) {
    const block = m[0];
    let title = field(block, "title");
    const link = safeLink(field(block, "link") || field(block, "guid"));
    if (!title || !link) continue;
    let source = field(block, "source") || defaultSource;
    if (splitSource) {
      const i = title.lastIndexOf(" - ");
      if (i > 10) { source = title.slice(i + 3).trim() || source; title = title.slice(0, i).trim(); }
    }
    const image = imageOf(block);
    out.push({ title, link, publishedAt: parseDate(field(block, "pubDate") || field(block, "dc:date")), source, summary: field(block, "description").slice(0, 400), ...(image ? { image } : {}) });
  }
  return out;
}

/**
 * The stories of a paper's NEWS SITEMAP (the file a paper gives search engines: for each story its address, headline, time and often its picture). Bartaman and Ei Samay publish one, fresher and fuller than any search of them and with the paper's
 * own addresses (Ei Samay's also carries the picture of each story). Newest first, at most `limit` of them (a sitemap holds two days of stories, three to five hundred).
 */
export function parseSitemap(xml: string, defaultSource: string, limit = 80): FeedItem[] {
  const out: FeedItem[] = [];
  for (const m of xml.matchAll(/<url>[\s\S]*?<\/url>/gi)) {
    const block = m[0];
    const link = safeLink(field(block, "loc"));
    const title = field(block, "news:title");
    if (!link || !title) continue;
    const pic = /<image:loc>([\s\S]*?)<\/image:loc>/i.exec(block)?.[1];
    const image = pic ? imageAddress(pic.replace(/<!\[CDATA\[|\]\]>/g, "")) : "";
    out.push({ title, link, publishedAt: parseDate(field(block, "news:publication_date")), source: defaultSource, summary: "", ...(image ? { image } : {}) });
  }
  return newestFirst(out).slice(0, limit);
}

/** I compare the headlines of two feeds that are the same story by this key: lower case, only letters, marks (the vowel signs of Hindi and Bengali) and digits, the first 60 of them. */
const KEYS = new Map<string, string>();
/** The headline with everything but letters and digits taken out (kept for each headline, as the words are: the merge asks for it again and again). */
export const titleKey = (t: string): string => {
  const hit = KEYS.get(t);
  if (hit !== undefined) return hit;
  const k = t.toLowerCase().replace(/[^\p{L}\p{N}\p{M}]+/gu, "").slice(0, 60);
  if (KEYS.size >= 6000) KEYS.delete(KEYS.keys().next().value as string);
  KEYS.set(t, k);
  return k;
};

/**
 * One list from several feeds, in the order of importance the feeds themselves give: the first story of each, then the second of each, and so on (a round robin; a feed of higher priority takes
 * more places in each round, see the weights argument), so that no one publisher fills the list; I show the same story from several papers (even worded differently) once. Stories older than `maxAgeHours` are dropped when they carry a date.
 *
 * One story, one card. The same event is worded differently by every paper, so I group stories by what they are about (sameStory), not by their exact headline. A story keeps the identity of its
 * FIRST report (`id`, with `firstAt` and `firstSource`), and I show it by its LATEST headline, so that when a paper adds to the story the card's headline changes and the card does not move; the other
 * papers are named (`also`). A story bridged by a third paper joins two groups into one, the earlier first report staying.
 */
export function mergeFeeds(feeds: FeedItem[][], limit: number, now: DateTime, maxAgeHours = 36, weights: number[] = []): FeedItem[] {
  const fresh = (i: FeedItem) => {
    if (!i.publishedAt) return true;
    const d = DateTime.fromISO(i.publishedAt);
    return !d.isValid || now.diff(d, "hours").hours <= maxAgeHours;
  };
  const lists = feeds.map((f) => f.filter(fresh));

  // I sort oldest first (the paper that had it first; undated last; a tie goes to the earlier feed).
  const flat = lists.flatMap((l, fi) => l.map((it, rank) => ({ it, fi, rank, t: it.publishedAt ? DateTime.fromISO(it.publishedAt).toMillis() : NaN })));
  const counts = wordCounts(flat.map((x) => x.it.title));
  const byFirst = [...flat].sort((a, b) => (Number.isNaN(a.t) && Number.isNaN(b.t) ? 0 : Number.isNaN(a.t) ? 1 : Number.isNaN(b.t) ? -1 : a.t - b.t) || a.fi - b.fi || a.rank - b.rank);
  const groups: Array<{ head: (typeof flat)[number]; members: Array<(typeof flat)[number]> }> = [];
  for (const x of byFirst) {
    // It joins every story that ANY of its headlines is the same as (the second paper may be nearer to the third than to the first); two stories it bridges become one, the earlier head staying.
    const hits = groups.filter((q) => q.head.it.link === x.it.link || q.members.some((m) => titleKey(m.it.title) === titleKey(x.it.title) || sameStory(m.it.title, x.it.title, counts, flat.length) || samePictureStory(m.it, x.it)));
    if (!hits.length) { groups.push({ head: x, members: [x] }); continue; }
    const g = hits[0];
    for (const o of hits.slice(1)) { g.members.push(...o.members); groups.splice(groups.indexOf(o), 1); }
    g.members.push(x);
  }
  // I show a story by its LATEST headline (so that a development shows), under the identity of its FIRST report, naming the other papers and where it began.
  const stories = new Map<FeedItem, FeedItem>();
  for (const g of groups) {
    const at = (m: { t: number }) => (Number.isNaN(m.t) ? -Infinity : m.t);
    const latest = g.members.reduce((best, m) => (at(m) > at(best) ? m : best), g.head);
    // The other papers go in the order the feeds were given (my order of priority), not the order they came in.
    const also = [...new Set([...g.members].sort((a, b) => a.fi - b.fi).map((m) => m.it.source).filter((n) => n !== latest.it.source))];
    // a picture: the shown headline's own, else the first the papers that carried the story gave (in the order of my priority)
    const image = latest.it.image ?? [...g.members].sort((a, b) => a.fi - b.fi).map((m) => m.it.image).find(Boolean);
    stories.set(g.head.it, { ...latest.it, id: g.head.it.link, firstAt: g.head.it.publishedAt, firstSource: g.head.it.source, ...(also.length ? { also } : {}), ...(image ? { image } : {}) });
  }
  // A story belongs to the paper of highest priority that carried it (the heaviest weight; among papers of the SAME level the one that reported it first, so that the order of the list favours none; then the earlier feed), at that paper's place in its feed: so a story that The Telegraph
  // and a paper of lower priority both had counts as The Telegraph's, however the two were first to report it. (Who reported first is the story's identity and is named on the card; it does not decide whose it is.)
  const weight = (fi: number) => Math.max(1, Math.floor(weights[fi] ?? 1));
  const slots: Array<Array<FeedItem | undefined>> = lists.map((l) => new Array<FeedItem | undefined>(l.length));
  for (const [head, story] of stories) {
    const g = groups.find((q) => q.head.it === head);
    if (!g) continue;
    const when = (m: { t: number }) => (Number.isNaN(m.t) ? Infinity : m.t);
    const better = (m: (typeof g.members)[number], b: (typeof g.members)[number]) => weight(m.fi) !== weight(b.fi) ? weight(m.fi) > weight(b.fi) : when(m) !== when(b) ? when(m) < when(b) : m.fi !== b.fi ? m.fi < b.fi : m.rank < b.rank;
    const owner = g.members.reduce((best, m) => (better(m, best) ? m : best), g.members[0]);
    if (owner.it.desk) story.desk = owner.it.desk;
    slots[owner.fi][owner.rank] = story;
  }
  // The round robin runs on these places (a story left out as a repeat does not move the others up). In each round a feed takes the next weights[i] places of its list (default 1): I give a paper of higher
  // priority more of the stories chosen, a paper of lower priority fewer, and equal weights are the same level.
  const out: FeedItem[] = [];
  for (let round = 0; out.length < limit && slots.some((l, i) => round * weight(i) < l.length); round++) {
    for (let i = 0; i < slots.length && out.length < limit; i++) {
      for (let pos = round * weight(i); pos < (round + 1) * weight(i) && pos < slots[i].length && out.length < limit; pos++) {
        const story = slots[i][pos];
        if (story) out.push(story);
      }
    }
  }
  return out;
}

/** The identity of a picture, whatever size or crop it was asked in: Bing's thumbnail by its id, any other by its address without the query. "" when there is none. */
export function pictureKey(image: string | undefined | null): string {
  if (!image) return "";
  try {
    const u = new URL(image);
    const id = u.hostname.endsWith("bing.com") ? u.searchParams.get("id") : null;
    return id ? `bing:${id}` : `${u.hostname}${u.pathname}`;
  } catch {
    return "";
  }
}

/**
 * ONE PICTURE, ONE STORY: two reports that carry the SAME PICTURE and whose headlines share at least three words (SAIL, Rourkela, safety) are the one story told in different words, whatever the rules of the headlines said ("SAIL Rourkela Steel Plant launches
 * safety initiative for contractual workers" and "SAIL's Rourkela Steel Plant Launches First Department-Level 'Surakshya Charcha' to Promote Workplace Safety", both with the photograph of the same meeting). The words are the guard against a stock picture
 * (a company's logo, a paper's default image) that two different stories carry: they must also be about the same thing.
 */
export function samePictureStory(a: Pick<FeedItem, "title" | "image">, b: Pick<FeedItem, "title" | "image">): boolean {
  const ka = pictureKey(a.image);
  if (!ka || ka !== pictureKey(b.image)) return false;
  const inB = wordsOf(b.title).set;
  return wordsOf(a.title).list.filter((w) => inB.has(w)).length >= 3;
}

/** A list with each story once by its picture (samePictureStory): the first stays (the list's order is the order of priority), and the paper that told it again is named among the others. */
export function onePerPicture<T extends FeedItem>(items: T[]): T[] {
  const kept: T[] = [];
  for (const it of items) {
    const at = kept.findIndex((k) => samePictureStory(k, it));
    if (at < 0) { kept.push(it); continue; }
    const k = kept[at];
    if (it.source !== k.source && !(k.also ?? []).includes(it.source)) kept[at] = { ...k, also: [...(k.also ?? []), it.source] };
  }
  return kept;
}

/** Returns the stories newest first, as a wire shows them (a story with no time goes last, in the order it had). `at` says which time counts. */
export function newestFirst<T extends { publishedAt: string }>(items: T[], at: (i: T) => string = (i) => i.publishedAt): T[] {
  const t = (i: T) => (at(i) ? DateTime.fromISO(at(i)).toMillis() : NaN);
  return items
    .map((it, k) => ({ it, k, t: t(it) }))
    .sort((a, b) => (Number.isNaN(a.t) && Number.isNaN(b.t) ? a.k - b.k : Number.isNaN(a.t) ? 1 : Number.isNaN(b.t) ? -1 : b.t - a.t || a.k - b.k))
    .map((x) => x.it);
}

/** A story's identity on the screen: the first report's link when the merge gave one, else its own link. */
export const storyKey = (i: { link: string; id?: string }): string => i.id ?? i.link;

/**
 * Tells what a refresh changed, by story identity: the stories that were not on the screen before (added), the ones that have left it (removed), and the ones that are still there but whose HEADLINE is now
 * another paper's, later one (changed: a development). Order does not count.
 */
export function diffStories<T extends { link: string; id?: string }>(before: T[], after: T[]): { added: T[]; removed: T[]; changed: T[] } {
  const had = new Map(before.map((i) => [storyKey(i), i])), has = new Set(after.map(storyKey));
  return {
    added: after.filter((i) => !had.has(storyKey(i))),
    removed: before.filter((i) => !has.has(storyKey(i))),
    changed: after.filter((i) => { const o = had.get(storyKey(i)); return !!o && o.link !== i.link; }),
  };
}

/* ---------------------------------- the same story from two papers ---------------------------------- */

/** Words that every headline has and that tell nothing about WHICH story it is. */
const FILLER = new Set(("a an the and or but of in on at to for from by with as is are was were be been it its this that these those not no than then so if into over after before about up out off per via vs " +
  "has have had will would can could may might do does did says said say amid new now just more most all you your we our they their he she his her who whom what when where why how which " +
  "live news today todays update updates latest breaking top key details detail explained know need here watch video videos photos photo see check read full list check opinion analysis " +
  "january february march april may june july august september october november december jan feb mar apr jun jul aug sep sept oct nov dec monday tuesday wednesday thursday friday saturday sunday " +
  // The small words of Hindi and of Bengali, which say nothing about which story it is.
  "के की का को में से पर ने और कि यह वह भी तो था थे थी है हैं हो एक इस उस कर लिए साथ बाद अब जो कुछ रहे रहा रही गया गई दी दिया किया बोले " +
  "এবং ও এর এই সেই করে করা হয় হবে হল হয়েছে না তার যে কী কি থেকে জন্য সঙ্গে পর একটি").split(" "));

/** Returns the telling words of a headline: lower case, apostrophes dropped, a trailing plural s removed, filler left out, each word once. I let letters AND their combining marks make a word (Hindi and Bengali vowel signs). */
/**
 * The words of a headline that say which story it is. I keep the answer for each headline (a bounded memory): the merge compares every headline with every story already made, and a headline was split into words again for each
 * comparison, which was most of the two seconds a language tab took to build (measured 28 Nov 2026: 2.2 of 2.6 seconds). The array is shared: nobody may change it.
 */
const WORDS = new Map<string, { list: string[]; set: Set<string> }>();
const MAX_WORDS_KEPT = 6000;
export function wordsOf(title: string): { list: string[]; set: Set<string> } {
  const hit = WORDS.get(title);
  if (hit) return hit;
  const out = new Set<string>();
  for (const raw of title.toLowerCase().replace(/['’‘`]/g, "").split(/[^\p{L}\p{N}\p{M}]+/u)) {
    if (!raw) continue;
    const w = raw.length > 3 && raw.endsWith("s") && !raw.endsWith("ss") ? raw.slice(0, -1) : raw;
    if (w.length < 2 || FILLER.has(raw) || FILLER.has(w) || /^(19|20)\d\d$/.test(w)) continue; // a year says nothing about which story, so I skip it
    out.add(w);
  }
  const made = { list: [...out], set: out };
  if (WORDS.size >= MAX_WORDS_KEPT) WORDS.delete(WORDS.keys().next().value as string);
  WORDS.set(title, made);
  return made;
}
export function storyWords(title: string): string[] {
  return wordsOf(title).list;
}
export function wordCounts(titles: string[]): Map<string, number> {
  const df = new Map<string, number>();
  for (const t of titles) for (const w of storyWords(t)) df.set(w, (df.get(w) ?? 0) + 1);
  return df;
}

export const isNumber = (w: string) => /^\d/.test(w);

/** I call a word DISTINCTIVE when few headlines of the batch use it: a name, a place, a figure; "Nvidia" in a week of Nvidia news is not, "Zakir" is. */
export const DISTINCT_MAX = 6;

/** The share of the shorter headline's weight that two headlines must have in common to be one story. */
export const SAME_SHARE = 0.4;

/**
 * Are these two headlines the same story? My rule: three things must hold, and a fourth must not:
 *  - they share at least three telling words;
 *  - at least TWO of the shared words are distinctive (few headlines of the batch use them), so that a week's running story ("Jensen Huang", "Nvidia", "CEO"), a section's template ("Roundup: Market
 *    Talk") or common words alone never make two different stories one;
 *  - the shared words carry at least SAME_SHARE of the weight of the shorter headline, a word weighing more the fewer headlines use it;
 *  - and they do NOT disagree on figures: if both have numbers and share none ("$65 billion", "$25 billion"), they are two stories with one template.
 * `counts` is the batch's wordCounts and `total` its number of headlines; without them every word weighs the same and every word counts as distinctive.
 */
export function sameStory(a: string, b: string, counts?: Map<string, number>, total = 0): boolean {
  const A = wordsOf(a).list, B = wordsOf(b).list, inB = wordsOf(b).set;
  const shared = A.filter((w) => inB.has(w));
  if (shared.length < 3) return false;
  const na = A.filter(isNumber), nb = new Set(B.filter(isNumber));
  if (na.length && nb.size && !na.some((n) => nb.has(n))) return false;
  if (counts && shared.filter((w) => (counts.get(w) ?? 1) <= DISTINCT_MAX).length < 2) return false;
  const weight = (w: string) => (counts && total ? Math.log(1 + total / Math.max(1, counts.get(w) ?? 1)) : 1);
  const sum = (ws: string[]) => ws.reduce((x, w) => x + weight(w), 0);
  const min = Math.min(sum(A), sum(B));
  return min > 0 && sum(shared) / min >= SAME_SHARE;
}
