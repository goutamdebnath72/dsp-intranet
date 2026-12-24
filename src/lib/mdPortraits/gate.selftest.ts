// src/lib/mdPortraits/gate.selftest.ts  (run: npx tsx src/lib/mdPortraits/gate.selftest.ts)
import { headsGate, HEADS_SIGN_IN_NOTE, HEADS_SIGN_IN_TEXT, HEADS_SIGN_IN_TITLE } from "./gate";
let failed = 0;
const ok = (name: string, c: boolean) => { console.log(`${c ? "PASS" : "FAIL"}  ${name}`); if (!c) failed++; };
ok("a signed-in reader opens the tab", headsGate("authenticated") === "open");
ok("a visitor who is not signed in is asked to sign in", headsGate("unauthenticated") === "signin");
ok("while the session is being checked (or unknown) the tab waits, so no notice flashes", headsGate("loading") === "checking" && headsGate("") === "checking" && headsGate("anything") === "checking");
ok("the notice says the portraits are for signed-in people, and asks plainly to sign in to see this tab", /signed-in/.test(HEADS_SIGN_IN_TEXT) && HEADS_SIGN_IN_NOTE === "Please sign in to see this tab." && /Sign in/.test(HEADS_SIGN_IN_TITLE));
if (failed) { console.log(`${failed} failed`); process.exit(1); }
console.log("all passed");
