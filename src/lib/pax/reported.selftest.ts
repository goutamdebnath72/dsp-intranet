// Run (from the project root): npx tsx --tsconfig tsconfig.json src/lib/pax/reported.selftest.ts
// The omnibar answers from BOTH lists: the master directory and the numbers IMS users reported (src/lib/pax/reported.ts; the rule is dsp-shared/paxReported).
import { buildPaxAnswer } from "./answer";
import { loadAnsweringRows, reportedPaxRows } from "./reported";
import type { PaxRow } from "./matcher";

let pass = 0, fail = 0;
const ok = (name: string, cond: boolean, extra = "") => { if (cond) pass++; else { fail++; console.log(`FAIL ${name} ${extra}`); } };

const master: PaxRow[] = [{ label: "CISF (Tumla Gate)", deptName: "CISF", location: "Tumla Gate", number: "40926", note: "", area: "plant" }];
const seen = [
  { deptName: "Civil", location: "STORE YARD", number: "45555", days: 3 },
  { deptName: "Civil", location: "STORE YARD", number: "45556", days: 1 }, // one day only: not enough
  { deptName: "CISF", location: "TUMLA GATE", number: "40926", days: 9 }, // the master has it already
];
const rep = reportedPaxRows(seen, master);
ok("only the number seen on enough days, and not in the master, is reported", rep.length === 1 && rep[0].number === "45555");
ok("a reported line is shaped like a directory line and carries the note", rep[0].label === "Civil (STORE YARD)" && rep[0].deptName === "Civil" && rep[0].location === "STORE YARD" && /Reported by IMS users/.test(rep[0].note));

// The omnibar's answer shows the reported number, with the note, next to the master's
const answer = buildPaxAnswer({ kind: "name", claim: "always", tokens: ["civil", "store", "yard"], optional: [], area: null, count: false, fault: false }, [...master, ...rep]);
const text = JSON.stringify(answer);
ok("the omnibar finds a reported number by its department and place", /45555/.test(text), text.slice(0, 200));
ok("and says that it is reported, not yet in the directory", /Reported by IMS users/.test(text));
ok("the master's own line is unchanged", !/Reported by IMS users/.test(JSON.stringify(buildPaxAnswer({ kind: "name", claim: "always", tokens: ["cisf", "tumla", "gate"], optional: [], area: null, count: false, fault: false }, [...master, ...rep]))));

// Without the second table the master answers alone, and no error reaches the person
const calls: string[] = [];
async function main() {
const rows = await loadAnsweringRows(async (sql) => {
  calls.push(sql);
  if (/pax_directory/.test(sql)) return [{ id: 1, label: "CISF (Tumla Gate)", dept_name: "CISF", location: "Tumla Gate", number: "40926", note: "", source: "portal", area: "plant" }];
  throw new Error('relation "ims.location_pax" does not exist');
});
ok("a missing second table leaves the master's answer alone", rows.length === 1 && rows[0].number === "40926" && calls.length === 2);
console.log(`${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
}
main();
