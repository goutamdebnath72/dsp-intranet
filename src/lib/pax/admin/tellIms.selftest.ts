// Run (from the project root): npx tsx --tsconfig tsconfig.json src/lib/pax/admin/tellIms.selftest.ts
// The signal to IMS (my rule, 2026-12-22): a saved change tells the IMS tab that opened this one, with one word and nothing else; no opener, or an opener that fails, is never an error.
import { readFileSync } from "node:fs";
import { PAX_SAVED_SIGNAL, tellImsPaxChanged } from "./tellIms";

let pass = 0, fail = 0;
const ok = (name: string, cond: boolean, extra = "") => {
  if (cond) pass++;
  else { fail++; console.log(`FAIL ${name} ${extra}`); }
};

const sent: Array<{ message: unknown; origin: string }> = [];
tellImsPaxChanged({ postMessage: (message, origin) => { sent.push({ message, origin }); } });
ok("one message goes to the opener", sent.length === 1);
ok("it holds one word and nothing else (no number, no name, no ticket)", JSON.stringify(sent[0]?.message) === JSON.stringify({ type: PAX_SAVED_SIGNAL }));
ok("the word is the one IMS listens for", PAX_SAVED_SIGNAL === "dsp-pax-directory-changed");
let threw = false;
try { tellImsPaxChanged(null); tellImsPaxChanged({ postMessage: () => { throw new Error("closed"); } }); } catch { threw = true; }
ok("no opener, or a closed one, is not an error", !threw);

const panel = readFileSync(new URL("../../../components/PaxAdminPanel.tsx", `file://${process.cwd()}/src/lib/pax/admin/x.ts`), "utf8");
ok("the panel tells IMS after an add, a change and a delete that the server accepted", /res\.ok && \(payload\.op === "add" \|\| payload\.op === "modify" \|\| payload\.op === "delete"\)\) tellImsPaxChanged\(\)/.test(panel));

console.log(`${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
