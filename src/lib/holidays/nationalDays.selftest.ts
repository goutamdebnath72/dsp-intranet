// Run: npx tsx --tsconfig tsconfig.selftest.json src/lib/holidays/nationalDays.selftest.ts </dev/null
// The four national holidays say so in an answer, by date and only for a Closed Holiday; any other holiday on the same date does not.
import { nationalDayNote } from "./nationalDays";
import { buildHolidayDetails } from "./format";

let pass = 0, fail = 0;
const ok = (name: string, cond: boolean, extra = "") => { if (cond) pass++; else { fail++; console.log(`FAIL ${name} ${extra}`); } };

const four: Array<[number, number, RegExp]> = [[1, 26, /Constitution of independent India was first implemented/], [5, 1, /International Labour Day/], [8, 15, /Independence Day of India/], [10, 2, /Mahatma Gandhi/]];
for (const [m, d, re] of four) {
  const n = nationalDayNote(m, d, "CH");
  ok(`${d}/${m} is a national holiday with its line`, !!n && /^National holiday/.test(n) && re.test(n) && /26 January, 1 May, 15 August and 2 October/.test(n), String(n));
}
ok("the same date as a festival or restricted holiday is not a national one", nationalDayNote(10, 2, "FH") === null && nationalDayNote(10, 2, "RH") === null);
ok("another date is not one", nationalDayNote(1, 27, "CH") === null && nationalDayNote(12, 25, "CH") === null);

const row = (name: string, date: string, type: string, note: string | null = null) => ({ name, aliases: null, type, date, categories: null, note });
const labels = { CH: "Closed", FH: "Festival", RH: "Restricted" };
let det = buildHolidayDetails([row("May Day", "2026-05-01", "CH")], labels);
ok("the answer's details carry the national line", /^National holiday/.test(det[0].explanation ?? "") && /International Labour Day/.test(det[0].explanation ?? ""));
det = buildHolidayDetails([row("Gandhi Jayanti", "2026-10-02", "CH", "Falls on a Friday.")], labels);
ok("a reason the calendar carries stays, after the national line", /Mahatma Gandhi/.test(det[0].explanation ?? "") && /Falls on a Friday\.$/.test(det[0].explanation ?? ""));
det = buildHolidayDetails([row("Durga Puja", "2026-10-02", "FH")], labels);
ok("a festival on 2 October gets no national line", det[0].explanation === null);
console.log(`nationalDays: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
