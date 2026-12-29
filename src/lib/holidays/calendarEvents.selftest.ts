// Run (from the project root): npx tsx --tsconfig tsconfig.json src/lib/holidays/calendarEvents.selftest.ts
// The People & Events calendar's data (my request, 2026-12-29): holiday rows -> the events of the shared calendar, the month list under it, the rows kept per year.

import { readFileSync } from "node:fs";
import { detectHolidayAdminIntent } from "./admin/intent";
import { addRows, holidayEvents, holidayManagerQuestion, monthHolidays, readHolidays, HOLIDAY_TONE, HOLIDAY_WORD } from "./calendarEvents";

let pass = 0, fail = 0;
const ok = (name: string, cond: boolean, extra = "") => { if (cond) pass++; else { fail++; console.log(`FAIL ${name} ${extra}`); } };

const rows = [
  { id: 1, date: "2026-12-24T00:00:00", name: "Christmas Eve", type: "RH" },
  { id: 2, date: "2026-12-25T00:00:00", name: "Christmas Day", type: "FH" },
  { id: 3, date: "2026-12-25T00:00:00", name: "Christmas Day", type: "RH" },
  { id: 4, date: "2027-01-01T00:00:00", name: "New Year", type: "CH" },
];
const list = readHolidays(rows);
const ev = holidayEvents(list);

ok("each type keeps the colour it had: closed red, festival blue, restricted purple; and a word for the line", HOLIDAY_TONE.CH === "#ef4444" && HOLIDAY_TONE.FH === "#3b82f6" && HOLIDAY_TONE.RH === "#9333ea" && HOLIDAY_WORD.CH === "Closed" && HOLIDAY_WORD.FH === "Festival" && HOLIDAY_WORD.RH === "Restricted");
ok("the events are by day (yyyy-MM-dd): 24 December has one, 25 December has two", ev["2026-12-24"]?.length === 1 && ev["2026-12-25"]?.length === 2 && ev["2027-01-01"]?.length === 1);
ok("an event has the word of its type, the name and its colour, in the order of the rows", JSON.stringify(ev["2026-12-25"]) === JSON.stringify([{ time: "Festival", title: "Christmas Day", tone: "#3b82f6" }, { time: "Restricted", title: "Christmas Day", tone: "#9333ea" }]));
ok("the name comes from `name` (as the API sends it) or `title`", readHolidays([{ id: 9, date: "2026-03-01T00:00:00", title: "Only title", type: "CH" }])[0].title === "Only title" && list[0].title === "Christmas Eve");
ok("the month list holds the holidays of the month of the day given, by day, and none of another month", monthHolidays(list, "2026-12-10").map((h) => h.id).join() === "1,2,3" && monthHolidays(list, "2027-01-15").map((h) => h.id).join() === "4" && monthHolidays(list, "2026-11-01").length === 0);
ok("a year fetched later is added without doubling a row already held", addRows(rows.slice(0, 2), rows.slice(1)).map((h) => h.id).join() === "1,2,3,4");
ok("a holiday has the JS Date the full-year calendar's library needs, made at the edge", list.every((h) => h.dateObj instanceof Date && h.dateObj.getTime() === h.date.toJSDate().getTime()));

const comp = readFileSync("src/components/PeopleCalendar.tsx", "utf8");
ok("the calendar tab uses the shared calendar with the year button, the colours and the line of the day (not the old library calendar)", /from "dsp-shared\/DateCalendar"/.test(comp) && /onYear=/.test(comp) && /events=\{events\}/.test(comp) && !/react-day-picker/.test(comp));
ok("the + is switched on only for those who may manage holidays (the server answers), and opens the search window with the Holiday Manager's words", /onAdd=\{manager !== null \?/.test(comp) && /\/api\/holidays\/can-manage/.test(comp) && /manage holidays/.test(comp));
ok("the full-year calendar opens for the year the card shows", /setYearOpen\(y\)/.test(comp) && /year=\{yearOpen \?\? year\}/.test(comp));
const top = readFileSync("src/components/TopBar.tsx", "utf8");
const opener = readFileSync("src/lib/help/openSearch.ts", "utf8");
ok("the + asks the question at once (no typing, no Enter): it sends the ask event, which TopBar turns into the launch question of the search window", /OMNIBAR_ASK_EVENT/.test(opener) && !/OMNIBAR_PREFILL_EVENT|setTimeout/.test(opener) && /addEventListener\(OMNIBAR_ASK_EVENT/.test(top) && /setLaunchQuestion\(q\);\s*setIsOmnibarOpen\(true\)/.test(top));
ok("the question the + asks is the Holiday Manager's own words for the year, written once, and the Manager's intent reader takes it as 'seed' with that year", holidayManagerQuestion(2026) === "manage holidays 2026" && /holidayManagerQuestion\(day\.slice\(0, 4\)\)/.test(comp) && /holidayManagerQuestion\(year\)/.test(comp) && JSON.stringify(detectHolidayAdminIntent(holidayManagerQuestion(2026))) === JSON.stringify({ op: "seed", prefill: { year: 2026 } }));
const hook = readFileSync("src/hooks/useOmniSearch.ts", "utf8");
const gate = readFileSync("src/components/StepUpGate.tsx", "utf8");
ok("the head start is only for a person who may manage holidays: nothing is asked while `manager` is null; then the page code, the search answer for the year and the door's status are asked ahead", /if \(manager === null\) return;\s*preloadManagementPanels\(\);\s*prefetchAnswer\(holidayManagerQuestion\(year\), manager \|\| undefined\);\s*warmStepUpGate\("admin"\);/.test(comp));
ok("the answer asked ahead has the address the search window makes for this question under Everything (same text, mode, ticket, selection), so the window finds it", /export function prefetchAnswer[\s\S]*?searchKey\(t, "semantic", ticketNo \|\| undefined, null, AUTO_SELECTION\)/.test(hook) && /triggerSearch\("semantic", \{ query: launchQuestion \}\)/.test(readFileSync("src/components/OmnibarModal.tsx", "utf8")));
ok("the door's head start is asked from the same endpoint and scope the gate uses, and again when the pointer comes to the card and at the press (never sends a code)", /const ENDPOINT = "\/api\/step-up"/.test(gate) && /askStepUpAhead\(ENDPOINT, scope\)/.test(gate) && /endpoint=\{ENDPOINT\}/.test(gate) && /onPointerEnter=\{manager !== null/.test(comp) && /warmStepUpGate\("admin"\);\s*askInSearchWindow/.test(comp));
ok("the route sends the asking person's own ticket back only when they may manage", /role \? \{ can: true, ticket \} : \{ can: false \}/.test(readFileSync("src/app/api/holidays/can-manage/route.ts", "utf8")));
const route = readFileSync("src/app/api/holidays/can-manage/route.ts", "utf8");
ok("the answer route only reads: GET, no store, the same authority rule as the search bar, and a person not signed in gets false", /export async function GET/.test(route) && !/export async function (POST|PUT|DELETE|PATCH)/.test(route) && /authorityForTicket/.test(route) && /no-store/.test(route) && /can: false/.test(route));

console.log(`calendarEvents selftest: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
