// Run (from the project root): npx tsx --tsconfig tsconfig.selftest.json src/lib/live/pictureRules.selftest.ts
// The rules every card list shares (pictureRules.ts) and how the sports list uses them (sports.ts): invented stories only.
import { DateTime } from "luxon";
import { applyFacts, lackingPicture, unlooked } from "./pictureRules";
import { buildSports, looksLikeSportsAnswer, priorityOf, sportsLacking, sportsLinks, SPORTS_LIMIT, SPORTS_MIN_SAVED, SPORTS_SOURCE_LINKS, SPORTS_SOURCES, withRoomForAll } from "./sports";
import type { PageFacts } from "./pageFacts";
import type { FeedItem } from "./rss";

let pass = 0, fail = 0;
const ok = (name: string, c: boolean, d = "") => { if (c) pass++; else { fail++; console.log("FAIL", name, d); } };

const IMG = "https://ichef.bbci.co.uk/ace/standard/240/cpsprodpb/a.jpg";
const IMG2 = "https://ichef.bbci.co.uk/ace/standard/240/cpsprodpb/b.jpg";
const item = (title: string, link: string, image?: string): FeedItem => ({ title, link, publishedAt: "2026-11-13T06:00:00Z", source: "BBC Sport", summary: "", ...(image ? { image } : {}) });
const facts = (rows: Array<[string, Partial<PageFacts>]>) => new Map<string, PageFacts>(rows.map(([l, f]) => [l, { image: null, paid: false, read: true, ...f }]));

// ---- applyFacts: the two rules
const a = item("India win by an innings", "https://www.bbc.com/sport/a", IMG);
const b = item("Paid story about a transfer", "https://www.bbc.com/sport/b", IMG);
const c = item("Story with no picture anywhere", "https://www.bbc.com/sport/c");
const d = item("Story whose page has the picture", "https://www.bbc.com/sport/d");
const f = facts([[a.link, {}], [b.link, { paid: true }], [c.link, {}], [d.link, { image: IMG2 }]]);
const kept = applyFacts([a, b, c, d], f);
ok("a paid story and a story with no picture are left out; the page's own picture is taken for a story whose feed gave none", kept.map((i) => i.link).join() === `${a.link},${d.link}` && kept[1].image === IMG2, JSON.stringify(kept));
ok("no facts at all (a test, a plain list): the list as it is", applyFacts([c], undefined).length === 1);
ok("a story with no picture may stay when the caller says a picture is not required", applyFacts([c], f, { requirePicture: false }).length === 1);
ok("a picture that cannot become a thumbnail (an oversized file, or a stock image by its address) is not a picture", applyFacts([item("x story", "https://www.bbc.com/sport/e", "https://static.toi.example/a,imgsize-17121652.cms"), item("y story", "https://www.bbc.com/sport/g", "https://ichef.bbci.co.uk/ht-generic_india3.jpg")], facts([["https://www.bbc.com/sport/e", {}], ["https://www.bbc.com/sport/g", {}]])).length === 0);

// ---- unlooked: pages still to be read
ok("the pages still to be read are those of readable papers not yet looked at, once each, in order, at most n", unlooked([a, c, a, d], facts([[a.link, {}]]), 5).join() === `${c.link},${d.link}` && unlooked([c, d], undefined, 1).length === 1);
ok("a paper whose pages are not read is not asked for", unlooked([item("y story", "https://nowhere.example/y")], undefined, 5).length === 0);

// ---- lackingPicture: what Bing is asked for
const same1 = item("Kohli hits a hundred in Mumbai", "https://www.bbc.com/sport/k1");
const same2 = item("Kohli hits a hundred in Mumbai", "https://www.thehindu.com/sport/k2");
const lack = lackingPicture([same1, same2, a, b], facts([[same1.link, {}], [same2.link, {}], [a.link, {}], [b.link, { paid: true }]]));
ok("a story told by two papers is searched once (the other link shares what is found); one with a picture or marked paid is not searched", lack.length === 1 && lack[0].link === same1.link && lack[0].same.join() === same2.link, JSON.stringify(lack));
ok("a story whose page has not been read yet is not searched (its page may give the picture); nor one already searched", lackingPicture([c], new Map()).length === 0 && lackingPicture([c], facts([[c.link, {}]]), 24, new Set([c.link])).length === 0);

// ---- the sports list
const NOW = DateTime.fromISO("2026-11-13T10:00:00Z");
const xml = (rows: Array<[string, string]>) => `<rss><channel>${rows.map(([t, l]) => `<item><title>${t}</title><link>${l}</link><pubDate>Fri, 13 Nov 2026 06:00:00 GMT</pubDate></item>`).join("")}</channel></rss>`;
const L1 = "https://www.bbc.com/sport/one", L2 = "https://www.bbc.com/sport/two", L3 = "https://www.bbc.com/sport/three";
const texts = [xml([["India beat Australia in the first Test", L1], ["Premier League: a late winner", L2], ["Tennis star pulls out of the Open", L3]]), null, null];
const sf = facts([[L1, { image: IMG }], [L2, { paid: true, image: IMG2 }], [L3, {}]]);
const sports = buildSports(texts, NOW, SPORTS_LIMIT, sf);
ok("the sports list with facts keeps only free stories that have a picture, each with its picture", sports.items.length === 1 && sports.items[0].link === L1 && sports.items[0].image === IMG && sports.items[0].groups.includes("india"), JSON.stringify(sports.items));
ok("the sports list without facts is the plain list", buildSports(texts, NOW).items.length === 3);
ok("sports pages to read: every story not yet looked at; none once all were", sportsLinks(texts, NOW, new Map()).length === 3 && sportsLinks(texts, NOW, sf).length === 0);
ok("sports stories lacking a picture, for the Bing search: the one whose page gave none and that is free", sportsLacking(texts, NOW, sf, new Set()).map((l) => l.link).join() === L3 && sportsLacking(texts, NOW, sf, new Set([L3])).length === 0);
ok("no feed answering is no list to search or read, not a crash", sportsLinks([null, null, null], NOW, sf).length === 0 && sportsLacking([null, null, null], NOW, sf, new Set()).length === 0);

// ---- a story told by a paid paper and a free one stands on the free copy; the stories most papers carry come first
{
  const T = "Gagan Narang elected president of the Indian Olympic Association", U = "Tennis star pulls out of the Open with a knee injury", V = "Another quiet story about local hockey league fixtures";
  const hindu = "https://www.thehindu.com/sport/narang", express = "https://indianexpress.com/article/narang", ht = "https://www.hindustantimes.com/sports/narang", other = "https://www.bbc.com/sport/tennis", lone = "https://www.bbc.com/sport/hockey";
  const blank = xml([]);
  const t2 = [null, xml([[T, hindu]]), xml([[U, other], [V, lone]]), xml([[T, express]]), null, xml([[T, ht]])];
  const f2 = facts([[hindu, { paid: true, image: IMG }], [express, { image: IMG2 }], [ht, { image: IMG }], [other, { image: IMG }], [lone, { image: IMG2 }]]);
  const list = buildSports(t2, NOW, SPORTS_LIMIT, f2).items;
  ok("a story the Hindu marks as paid but the Indian Express tells free is shown, from the free copy (the paid copy does not take the story out)", list.some((i) => i.title === T && i.link !== hindu), JSON.stringify(list.map((i) => i.link)));
  ok("a paid copy is never shown, even for a story told by many", list.every((i) => i.link !== hindu));
  const cut = buildSports(t2, NOW, 1, f2).items; // one place in each kind
  ok("when the list must be cut, the story that most papers carry stays over stories told by one (and the quiet hockey story goes first)", cut.some((i) => i.title === T) && !cut.some((i) => i.title === V), JSON.stringify(cut.map((i) => i.title)));
  void blank;
}

// ---- the tabs: a story is in India or in World, never both; the cap is for each kind, so no count is a fixed total
{
  const rows: Array<[string, string]> = [["India beat Pakistan in the World Cup final", "https://www.bbc.com/sport/e1"], ["Messi scores twice as Argentina qualify", "https://www.bbc.com/sport/e2"], ["Grand Slam: Wimbledon final set", "https://www.bbc.com/sport/e3"]];
  const ff = facts(rows.map(([, l], k) => [l, { image: `https://ichef.bbci.co.uk/ace/standard/240/cpsprodpb/e${k}.jpg` }] as [string, Partial<PageFacts>]));
  const out = buildSports([xml(rows), null, null], NOW, SPORTS_LIMIT, ff).items;
  ok("a World Cup in which India plays is in India only, the other World Cup story in World only", out.every((i) => i.groups.length === 1) && out.filter((i) => i.groups[0] === "india").length === 1 && out.filter((i) => i.groups[0] === "world").length === 2, JSON.stringify(out.map((i) => [i.title, i.groups])));
  const many = Array.from({ length: 70 }, (_, k) => [k % 2 ? `India win match ${k}` : `Brazil win match ${k}`, `https://www.bbc.com/sport/m${k}`] as [string, string]);
  const fm = facts(many.map(([, l], k) => [l, { image: `https://ichef.bbci.co.uk/ace/standard/240/cpsprodpb/m${k}.jpg` }] as [string, Partial<PageFacts>]));
  const big = buildSports([xml(many), null, null], NOW, 10, fm).items;
  ok("each kind keeps at most the cap (10 here), so the two tabs hold up to twice that, not a fixed total", big.filter((i) => i.groups[0] === "india").length === 10 && big.filter((i) => i.groups[0] === "world").length === 10 && big.length === 20);
}

// ---- what may be taken back from the database
const story = (k: number) => ({ ...a, link: `https://www.bbc.com/sport/s${k}`, image: IMG, groups: ["india"] });
const good = { verified: true as const, items: Array.from({ length: SPORTS_MIN_SAVED }, (_, k) => story(k)), used: ["BBC Sport"], failed: [] };
ok("a saved sports answer is taken only when every story has an https picture, the list is marked looked-at, and it is not thin", looksLikeSportsAnswer(good) && !looksLikeSportsAnswer({ ...good, verified: undefined }) && !looksLikeSportsAnswer({ ...good, items: [] }) && !looksLikeSportsAnswer({ ...good, items: good.items.slice(0, SPORTS_MIN_SAVED - 1) }) && !looksLikeSportsAnswer({ ...good, items: [{ ...good.items[0], image: undefined }, ...good.items.slice(1)] }) && !looksLikeSportsAnswer({ ...good, items: [{ ...good.items[0], image: "http://x.com/p.jpg" }, ...good.items.slice(1)] }) && !looksLikeSportsAnswer(null));

// ---- what comes first: the controversies and the deaths, India before the world
const pr = (title: string) => priorityOf({ title, summary: "" });
ok("a controversy or a death in Indian sport is first (0)", [pr("Gambhir's remarks on commentators: Shastri, Ashwin slam India coach"), pr("Kalyan Chaubey under pressure to resign as Bhutia condemns AIFF chief"), pr("Vinod Kambli hospitalised again with blood clot in brain"), pr("Former India hockey captain dies at 78")].every((p) => p === 0));
ok("a controversy or a death in the world's sport is next (1)", [pr("Ronaldo quits Portugal after row with coach"), pr("Football legend passes away aged 80, tributes pour in"), pr("Premier League club banned from signing players")].every((p) => p === 1));
ok("other Indian stories are 2, everything else 3, and everyday words of the game are not taken for a row or a death (in a row, Grand Slam, a century slammed, death overs, a dead rubber, rip through)", pr("Gagan Narang elected IOA president, PT Usha out") === 2 && pr("India win third ODI in a row") === 2 && pr("Kohli slams a century as India beat Australia") === 2 && pr("Bumrah rips through the Australian batting") === 2 && pr("Man City storm to victory over Leeds") === 3 && pr("Death overs plan decides the T20 for England") === 3 && pr("Dead rubber at Perth as England chase") === 3 && pr("Verstappen wins the Abu Dhabi Grand Prix") === 3 && pr("Grand Slam draw announced") === 3);
{
  const L = [1, 2, 3, 4].map((k) => `https://www.bbc.com/sport/p${k}`);
  const rows: Array<[string, string]> = [["Verstappen wins the Abu Dhabi Grand Prix", L[0]], ["Kohli slams a century as India beat Australia", L[1]], ["Ronaldo quits Portugal after row with coach", L[2]], ["Gambhir row: Shastri and Ashwin slam India coach", L[3]]];
  const tx = [xml(rows), null, null];
  const ff = facts(L.map((l, k) => [l, { image: k % 2 ? IMG2 : IMG }] as [string, Partial<PageFacts>]));
  const shown = buildSports(tx, NOW, SPORTS_LIMIT, ff).items.map((i) => i.link);
  ok("the list shows the Indian controversy first, the world's controversy next, then the Indian story, then the rest", shown.join() === [L[3], L[2], L[1], L[0]].join(), shown.join());
  const cut = buildSports(tx, NOW, 1, ff).items.map((i) => i.link);
  ok("when each kind is cut (one place in India, one in the World), it is the ordinary stories that go", cut.length === 2 && cut.includes(L[3]) && cut.includes(L[2]), cut.join());
}
{
  const mk = (n: number, title: string) => Array.from({ length: n }, (_, k) => item(`${title} ${k}`, `https://www.bbc.com/sport/${title.replace(/\W+/g, "")}${k}`, IMG));
  const sorted = [...mk(30, "Gambhir row slam by India legends"), ...mk(30, "India win the match tonight"), ...mk(30, "Verstappen wins the grand prix")];
  const kinds = (xs: FeedItem[]) => [0, 1, 2, 3].map((t) => xs.filter((i) => priorityOf(i) === t).length);
  const got = withRoomForAll(sorted, 40);
  ok("a full list leaves room for every kind: about 55% controversies and deaths, 25% other Indian stories, the rest everything else", got.length === 40 && kinds(got).join() === "22,0,10,8" && got[0] === sorted[0], kinds(got).join());
  const quiet = withRoomForAll([...mk(3, "Gambhir row slam by India legends"), ...mk(50, "Verstappen wins the grand prix")], 40);
  ok("a quiet day for controversies hands its room on, so the list is still full", quiet.length === 40 && kinds(quiet).join() === "3,0,0,37", kinds(quiet).join());
  ok("it never invents stories, and keeps the order given", withRoomForAll(mk(5, "India win the match tonight"), 40).length === 5 && withRoomForAll(sorted, 10).every((i, k, a) => k === 0 || sorted.indexOf(a[k - 1]) < sorted.indexOf(i)));
}
ok("every source of the list has its link under the card", SPORTS_SOURCES.every((s) => SPORTS_SOURCE_LINKS.some((l) => l.name === s.name)) && SPORTS_SOURCE_LINKS.length === SPORTS_SOURCES.length);

console.log(`pictureRules selftest: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
