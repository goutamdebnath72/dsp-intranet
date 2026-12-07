// Run (from the project root): npx tsx --tsconfig tsconfig.selftest.json src/tools/dsphistory/heads.selftest.ts
// The heads of the plant as listed from the framed portraits: strictly in order, no overlap, every date a real day, tenure text and length right, and (where the owner's seed folder is here) a portrait for every head.
import { existsSync, readFileSync } from "node:fs";
import { HEADS, again, dayText, decadeOf, initialsOf, lengthOf, numberOf, orderedHeads, portraitSrc, tenureText, type MdHead } from "./heads";

let pass = 0, fail = 0;
const ok = (name: string, c: boolean, d = "") => { if (c) pass++; else { fail++; console.log("FAIL", name, d); } };
const real = (iso: string) => /^\d{4}-\d{2}-\d{2}$/.test(iso) && new Date(iso + "T00:00:00Z").toISOString().slice(0, 10) === iso;

ok("29 heads: the 28 framed portraits and the head now in charge, with distinct ids", HEADS.length === 29 && new Set(HEADS.map((h) => h.id)).size === 29);
ok("every date is a real day", HEADS.every((h) => real(h.from) && (h.to === null || real(h.to))));
ok("strictly in the order they took charge: each begins after the one before began, and not before the one before ended", HEADS.every((h, i, a) => i === 0 || (a[i - 1].from < h.from && a[i - 1].to !== null && a[i - 1].to! <= h.from)));
ok("every head ends on or after the day he began; only the last is still in charge", HEADS.every((h) => h.to === null || h.to >= h.from) && HEADS.filter((h) => h.to === null).length === 1 && HEADS[HEADS.length - 1].to === null);
ok("the first is K K Sen (August 14, 1956) and the 28th is Alok Verma, who left on July 14, 2025; the next took charge the day after", HEADS[0].id === "sen" && HEADS[0].from === "1956-08-14" && HEADS[27].id === "verma" && HEADS[27].to === "2025-07-14" && HEADS[28].from === "2025-07-15");
ok("the dates are those of the frames: Neogi 09-11-1960 to 01-09-1963, Bell 02-09-1963 to 31-03-1965, Wadhera 28-03-1968 to 01-08-1971, S B Singh 09-02-1996 to 31-03-2001, Rath 24-03-2016 to 10-10-2018, B P Singh 19-04-2022 to 07-01-2025",
  (() => { const g = (id: string) => HEADS.find((h) => h.id === id)!; return g("neogi").from === "1960-11-09" && g("neogi").to === "1963-09-01" && g("bell").from === "1963-09-02" && g("bell").to === "1965-03-31" && g("wadhera").from === "1968-03-28" && g("wadhera").to === "1971-08-01" && g("sbsingh").from === "1996-02-09" && g("sbsingh").to === "2001-03-31" && g("rath").from === "2016-03-24" && g("rath").to === "2018-10-10" && g("bpsingh").from === "2022-04-19" && g("bpsingh").to === "2025-01-07"; })());
ok("the numbering is never by hand: a head written anywhere in the list takes his place by date (typed last, typed first, or removed)", (() => {
  const newcomer: MdHead = { id: "x", name: "A Newcomer", from: "1985-01-01", to: "1985-12-31" };
  const a = orderedHeads([...HEADS, newcomer]), b = orderedHeads([newcomer, ...HEADS.slice().reverse()]);
  return numberOf(a, "x") === numberOf(b, "x") && numberOf(a, "x") === numberOf(HEADS, "mukherjee") + 1 && numberOf(a, "sbsingh") === numberOf(HEADS, "sbsingh") + 1 && HEADS.every((h, i) => numberOf(HEADS, h.id) === i + 1) && orderedHeads(HEADS.slice(0, 5)).length === 5;
})());
ok("Anirban Dasgupta has two terms (2018-19 and January to April 2025); the second is 'again', no other head is", HEADS.filter((h) => h.name === "Anirban Dasgupta").length === 2 && again(HEADS, "dasgupta2") && !again(HEADS, "dasgupta1") && HEADS.filter((h) => again(HEADS, h.id)).length === 1);
ok("dates are written month first: August 14, 1956; tenure line for the first and for the head in charge", dayText("1956-08-14") === "August 14, 1956" && tenureText(HEADS[0]) === "August 14, 1956 to November 8, 1960" && tenureText(HEADS[28]) === "July 15, 2025 to now");
ok("how long a head served, in words: K K Sen (August 14, 1956 to November 8, 1960) is 4 years 2 months; Bajaj (2009-11-01 to 2012-04-30) 2 years 6 months", lengthOf(HEADS[0]) === "4 years 2 months" && lengthOf(HEADS.find((h) => h.id === "bajaj")!) === "2 years 6 months");
ok("lengths: 12 months exactly is '1 year'; 2012-05-01 to 2015-12-10 is '3 years 7 months'; 2001-03-31 to 2001-05-21 is '52 days'; open ended is null", lengthOf({ id: "a", name: "A", from: "2011-05-01", to: "2012-04-30" }) === "1 year" && lengthOf(HEADS.find((h) => h.id === "pksingh")!) === "3 years 7 months" && lengthOf(HEADS.find((h) => h.id === "pandey")!) === "52 days" && lengthOf(HEADS[28]) === null);
ok("the colour of a ring is by the decade he took charge: 1956 is the 1950s, 1963 the 1960s, 2025 the 2020s", decadeOf(HEADS[0]) === 1950 && decadeOf(HEADS[2]) === 1960 && decadeOf(HEADS[28]) === 2020);
ok("initials for the oval: K K Sen KS, Major General B P Wadhera BW, Dr K C Agrawal KA, Somdev Das SD", initialsOf("K K Sen") === "KS" && initialsOf("Major General B P Wadhera") === "BW" && initialsOf("Dr K C Agrawal") === "KA" && initialsOf("Somdev Das") === "SD");
ok("the portrait is served from the route, never from a file of the web folder", HEADS.every((h) => portraitSrc(h.id) === `/api/md-portrait/${h.id}`));
ok("a letter or digit cut off in the photograph is said in the entry's note (five of them), and no other entry has a note except the head not on the wall", HEADS.filter((h) => /cut off in the photograph/.test(h.note ?? "")).length === 5 && HEADS.filter((h) => h.note && !/cut off/.test(h.note)).map((h) => h.id).join() === "mishra");

// the cleaned portraits (kept in the database): when the seed folder is here, every head has a 3:4 picture of the right kind and size
const dir = "db-seed/md-portraits";
if (existsSync(dir)) {
  const dims = (b: Buffer) => { // WebP VP8 (lossy): width and height are 14-bit fields at bytes 26..29
    return b.toString("ascii", 12, 16) === "VP8 " ? { w: b.readUInt16LE(26) & 0x3fff, h: b.readUInt16LE(28) & 0x3fff } : { w: 0, h: 0 };
  };
  ok("every head has a portrait file in db-seed/md-portraits (WebP, under 200 KB, the database's limit)", HEADS.every((h) => existsSync(`${dir}/${h.id}.webp`) && readFileSync(`${dir}/${h.id}.webp`).length < 200_000 && readFileSync(`${dir}/${h.id}.webp`).toString("ascii", 0, 4) === "RIFF"));
  ok("every portrait is exactly 3:4 (the oval's shape) and at least 354 px wide", HEADS.every((h) => { const { w, h: hh } = dims(readFileSync(`${dir}/${h.id}.webp`)); return w >= 354 && Math.abs(w / hh - 0.75) < 0.002; }));
} else console.log("(db-seed/md-portraits is not on this machine: the portrait files are not checked)");

console.log(`heads: ${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
