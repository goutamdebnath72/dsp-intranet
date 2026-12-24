/** Self-test of the initials rule. Run: npx tsx --tsconfig tsconfig.json src/lib/search/nameInitials.selftest.ts (it needs no database). */
import { readTypedName } from "./nameInitials";

let pass = 0, fail = 0;
const ok = (name: string, c: boolean, d = "") => { if (c) pass++; else { fail++; console.log("FAIL", name, d); } };
const fits = (typed: string, stored: string) => { const r = readTypedName(typed).positionRule; return r === null ? null : new RegExp(r, "i").test(stored); };

ok("THE CASE: p k das keeps PIJUSH KANTI DAS", fits("p k das", "PIJUSH KANTI DAS") === true);
ok("p k das keeps PRADIP KUMAR DAS", fits("p k das", "PRADIP KUMAR DAS") === true);
ok("p k das drops KANKAN DAS (first name K, one name only)", fits("p k das", "KANKAN DAS") === false);
ok("p k das drops PARTH DAS", fits("p k das", "PARTH DAS") === false);
ok("p k das drops PINTU DAS", fits("p k das", "PINTU DAS") === false);
ok("p k das drops KALYAN DAS", fits("p k das", "KALYAN DAS") === false);
ok("p k das drops MAN PURAN DAS (initials in the wrong place)", fits("p k das", "MAN PURAN DAS") === false);
ok("p k das drops KUMAR PRADIP DAS (K before P)", fits("p k das", "KUMAR PRADIP DAS") === false);
ok("p k das keeps a longer name with a middle word before the surname", fits("p k das", "PRADIP KUMAR SEKHAR DAS") === true);
ok("p k das drops a name where K is not second", fits("p k das", "PRADIP SEKHAR KUMAR DAS") === false);
ok("p das: first name starts with P", fits("p das", "PINTU DAS") === true && fits("p das", "KANKAN DAS") === false);
ok("p das keeps a three-word name too", fits("p das", "PIJUSH KANTI DAS") === true);
ok("dots are read as spaces: P.K. Das", readTypedName("P.K. Das").words.length === 3 && fits("P.K. Das", "PRADIP KUMAR DAS") === true);
ok("P. K. Das", fits("P. K. Das", "PRADIP KUMAR DAS") === true);
ok("full words go to the phonetic match", readTypedName("p k das").fullWords === "das");
ok("a middle full word: p kumar das", readTypedName("p kumar das").fullWords === "kumar das" && fits("p kumar das", "PRADIP KUMAR DAS") === true);
ok("only initials: p k d", readTypedName("p k d").fullWords === "" && fits("p k d", "PRADIP KUMAR DAS") === true && fits("p k d", "PINTU DAS") === false);
ok("no initial typed: no rule (unchanged search)", readTypedName("pradip kumar das").positionRule === null);
ok("PK is one word, not two initials", readTypedName("pk das").positionRule === null);
ok("a single word: no rule", readTypedName("das").positionRule === null);
ok("a single letter alone: no rule", readTypedName("p").positionRule === null);
ok("a letter that is a regex character cannot break the rule", (() => { try { readTypedName("x y das"); return true; } catch { return false; } })());

console.log(`nameInitials selftest: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
