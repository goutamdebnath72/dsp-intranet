// Run (from the project root): npx tsx --tsconfig tsconfig.json src/lib/nl2sql/cohortSplit.selftest.ts
import { cohortSplit, cohortSplitDisplay, cohortSplitHeadline } from "./cohortSplit";

let pass = 0, fail = 0;
const eq = (name: string, got: unknown, want: unknown) => {
  if (JSON.stringify(got) === JSON.stringify(want)) pass++;
  else { fail++; console.log(`FAIL ${name} got ${JSON.stringify(got)} want ${JSON.stringify(want)}`); }
};

const WANT = { total: 6374, executives: 1139, nonExecutives: 5235 };
const sets: Array<[string, string[], Record<string, unknown>]> = [
  ["executives / non_executives / total", ["total", "executives", "non_executives"], { total: 6374, executives: 1139, non_executives: 5235 }],
  ["officers / workers / total_employees", ["total_employees", "officers", "workers"], { total_employees: 6374, officers: 1139, workers: 5235 }],
  ["friendly titles as column names", ["Total Employees", "Officers (Executives)", "Workers (Non-Executives)"], { "Total Employees": 6374, "Officers (Executives)": 1139, "Workers (Non-Executives)": 5235 }],
  ["no total column", ["executives", "non_executives"], { executives: 1139, non_executives: 5235 }],
  ["order reversed", ["non_executives", "executives", "total"], { non_executives: 5235, executives: 1139, total: 6374 }],
  ["staff / officers / count", ["count", "officers", "staff"], { count: 6374, officers: 1139, staff: 5235 }],
  ["numbers as text (from the database)", ["total", "exec", "nonexec"], { total: "6374", exec: "1139", nonexec: "5235" }],
];
const numbers = (c: string[], r: Record<string, unknown>) => { const x = cohortSplit(c, r); return x && { total: x.total, executives: x.executives, nonExecutives: x.nonExecutives }; };
for (const [name, cols, row] of sets) eq(name, numbers(cols, row), WANT);

eq("the same sentence for every naming", new Set(sets.map(([, c, r]) => cohortSplitHeadline(cohortSplit(c, r)!))).size, 1);
eq("the sentence", cohortSplitHeadline(WANT), "6,374 people found: 1,139 executives and 5,235 non-executives.");
eq("one of each", cohortSplitHeadline({ total: 2, executives: 1, nonExecutives: 1 }), "2 people found: 1 executive and 1 non-executive.");
eq("only one cohort column: not a split", cohortSplit(["total", "executives"], { total: 5, executives: 5 }), null);
eq("not a number: not a split", cohortSplit(["executives", "non_executives"], { executives: "many", non_executives: 2 }), null);

// the table: the same title and headings for every naming
const shown = sets.map(([, c, r]) => { const d = cohortSplitDisplay(c, () => "number", cohortSplit(c, r)!); return JSON.stringify([d?.title, d?.columns.map((x) => x.label)]); });
eq("the same table title and headings for every naming that has a total", new Set(shown.filter((_, i) => sets[i][1].length === 3)).size, 1);
eq("the headings", JSON.parse(shown[1])[1], ["Total Employees", "Executives", "Non-Executives"]);
eq("another column stays after them", cohortSplitDisplay(["division", "executives", "non_executives"], () => "text", cohortSplit(["division", "executives", "non_executives"], { division: "A", executives: 1, non_executives: 2 })!)?.columns.map((x) => x.key), ["executives", "non_executives", "division"]);

console.log(`cohortSplit selftest: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
