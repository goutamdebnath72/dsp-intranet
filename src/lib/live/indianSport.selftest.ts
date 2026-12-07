// src/lib/live/indianSport.selftest.ts
// Run: npx tsx --tsconfig tsconfig.selftest.json src/lib/live/indianSport.selftest.ts
// Tests: which sports stories are India's (words, then the story's own page). Invented pages; headlines are of stories seen in the feeds on 7 Dec 2026.
import { DateTime } from "luxon";
import { classify, buildSports, kindOf } from "./sports";
import { INDIA, indianPage, isIndian } from "./indianSport";
import { factsOfPage } from "./pageFacts";

let pass = 0, fail = 0;
const ok = (name: string, cond: boolean, extra?: unknown) => { if (cond) pass++; else { fail++; console.log(`FAIL ${name}`, extra ?? ""); } };
const kind = (title: string, summary = "") => kindOf({ groups: classify({ title, summary }) });

// ---- the words
ok("the stories the owner pointed out are India's from their words alone (home team, home competition, an Indian player)", [
  "Safvan, Salam power Baroda to third Syed Mushtaq Ali Trophy title",
  "Guwahati Masters: Isharani Baruah overcomes in-form Tanvi in front of home crowd",
  "18 years after Yusuf Pathan, Rasikh Salam Dar scripts rare T20 final feat",
  "‘Below the belt, simply not cricket’: Kapil Dev slams Gautam Gambhir over personal attacks",
  "Blood clot in brain: Vinod Kambli admitted to hospital, undergoing robotic therapy",
].every((t) => kind(t) === "india"));
ok("a state, a city, a home league or an Indian body is India's (Vidarbha, Kochi, Pro Kabaddi, Khelo India, the Ranji Trophy, the Durand Cup)", ["Vidarbha reach the final", "Kochi hosts the national chess meet", "Pro Kabaddi League: Patna Pirates win", "Khelo India Games open in Bihar", "Ranji Trophy: Mumbai bowled out for 90", "Durand Cup quarter-finals set"].every((t) => kind(t) === "india"));
ok("foreign stories are International (Premier League, F1, La Liga, the NFL, tennis, the Big Bash, snooker, golf)", [
  "Manchester United end wait for Premier League win after fan protest delays kick-off", "Max Verstappen Claims Fifth Victory Of 2026 In Dramatic Abu Dhabi Finish", "La Liga: Real Madrid Drop More Points In 1-1 Draw With Athletic Bilbao",
  "Jahmyr Gibbs injury update: Lions RB questionable to return after suffering ankle injury vs Falcons", "Nick Kyrgios hits back at ‘false’ reports of ‘unprovoked abuse’ at charity tennis event", "Gardner brilliance ends Sixers' title drought in dramatic final", "Trump wins third UK Championship title", "Kumar Sangakkara joins the commentary team", "Messi scores twice as Argentina qualify",
].every((t) => kind(t) === "world"), [
  "Manchester United end wait for Premier League win after fan protest delays kick-off", "Kumar Sangakkara joins the commentary team", "Messi scores twice as Argentina qualify"].map((t) => [t, kind(t)]));
ok("'sail' (the verb) and 'super cup' do not make a story India's", kind("Spain sail past Norway into the final") === "world" && kind("Real Madrid win the UEFA Super Cup") === "world");
ok("a story is never both: classify gives one kind", classify({ title: "India beat Pakistan in the World Cup final", summary: "" }).length === 1);

// ---- the story's own page
const page = (head: string, paras: string[] = []) => `<html><head>${head}</head><body><nav><a href="/india">India</a> <a href="/cricket">Cricket</a></nav>${paras.map((p) => `<p>${p}</p>`).join("")}</body></html>`;
const LONG = (t: string) => `${t} ${"The match went on through the afternoon under bright lights. ".repeat(2)}`;
ok("a page whose description says India is India's", indianPage(page('<meta name="description" content="Andhra were bowled out for 150 in the final of a domestic tournament in India">')));
ok("a page whose opening paragraphs say Indian is India's (the menu's 'India' link does not count)", indianPage(page("", [LONG("Rasikh Salam Dar produced an all-round performance as an Indian cricketer in the final."), LONG("The second paragraph.")])));
ok("a page that says nothing of India, apart from a menu link, is not", !indianPage(page('<meta name="description" content="Manchester United beat Coventry after the protest">', [LONG("The match was delayed by 95 minutes after the protest."), LONG("Pochettino won his first game.")])));
ok("the papers' own names and their search keywords ('sports news India', 'cricket news India', 'Indian Express sports', 'Times of India') say nothing of the story", !indianPage(page('<meta name="news_keywords" content="Ricky Ponting, sandpapergate ball-tampering scandal, Australian cricket news, cricket news India, sports news India, Indian Express sports"><meta name="description" content="Ricky Ponting speaks to the Times of India about Australia">')));
ok("a word in the keywords alone is not enough (a story of Ronaldo's goals that names Chhetri once), three are", !indianPage(page('<meta name="keywords" content="Cristiano Ronaldo, 1000 goals, Sunil Chhetri">', [LONG("Ronaldo spoke of the target."), LONG("Second."), LONG("Third."), LONG("Later the Indian forward came up.")])) && indianPage(page('<meta name="keywords" content="Viswanathan Anand, D Gukesh, Gukesh, FIDE">')));
ok("a word later in a long piece (past the third paragraph) is not the subject", !indianPage(page("", [LONG("One."), LONG("Two."), LONG("Three."), LONG("Four, with an Indian cricketer, India and the IPL named.")])));
ok("the other stories a news site embeds in its page data do not count (a script's headlines of Indian Railways, Bihar, Modi)", !indianPage(page('<script id="__NEXT_DATA__" type="application/json">{"description":"Indian Railways says food cannot be arranged","keywords":"RJD, Bihar Assembly, Modi"}</script>', [LONG("Kyrgios was slapped after a tirade at an exhibition."), LONG("Two.")])));
ok("the page's answer is part of its facts", factsOfPage(page('<meta name="description" content="Syed Mushtaq Ali Trophy final">'), "https://www.espncricinfo.com/story/1").indian === true && factsOfPage(page(""), "https://www.bbc.com/sport/1").indian === false);

// ---- in the list
const xml = (rows: Array<[string, string]>) => `<rss><channel>${rows.map(([t, l]) => `<item><title>${t}</title><link>${l}</link><pubDate>Mon, 07 Dec 2026 08:00:00 GMT</pubDate><media:thumbnail url="https://ichef.bbci.co.uk/ace/standard/240/cpsprodpb/${encodeURIComponent(t.slice(0, 6))}.jpg"/></item>`).join("")}</channel></rss>`;
{
  const NOW = DateTime.fromISO("2026-12-07T09:00:00Z");
  const odd = "Zxqvt Plmnb overcomes the seed in three games", other = "Kimi Antonelli moved by the emotional tribute";
  const rows: Array<[string, string]> = [[odd, "https://www.espncricinfo.com/story/odd"], [other, "https://www.espncricinfo.com/story/other"]];
  const facts = new Map([
    ["https://www.espncricinfo.com/story/odd", { image: "https://ichef.bbci.co.uk/ace/standard/240/cpsprodpb/odd1.jpg", paid: false, read: true, indian: true }],
    ["https://www.espncricinfo.com/story/other", { image: "https://ichef.bbci.co.uk/ace/standard/240/cpsprodpb/oth1.jpg", paid: false, read: true, indian: false }],
  ]);
  const list = buildSports([xml(rows)], NOW, 30, facts).items;
  ok("a story naming nobody listed goes to India when its page says India, and the other stays International", list.find((i) => i.title === odd)?.groups.join() === "india" && list.find((i) => i.title === other)?.groups.join() === "world", JSON.stringify(list.map((i) => [i.title, i.groups])));
  ok("without the page, the same story is read from its words only", isIndian({ title: odd }) === false && isIndian({ title: odd }, true) === true);
}
ok("INDIA is a real expression over many words (a list that is long is the first layer, not the only one)", INDIA.source.length > 4000);

console.log(`indianSport: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
