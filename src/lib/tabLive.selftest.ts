// Run (from the project root): npx tsx --tsconfig tsconfig.json src/lib/tabLive.selftest.ts
// The take-over of a new tab from the older ones: with none open nothing is found; older tabs that answer are found, told whether any is signed in, and retired (all of them, once); a retired or closed tab no longer answers; a tab never answers itself.
import { keepTabListed, readPending, rememberPending, clearPending, relocate } from "./tabLive";

let pass = 0, fail = 0;
const ok = (name: string, cond: boolean) => { if (cond) pass++; else { fail++; console.log(`FAIL ${name}`); } };
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const none = await relocate(120, "new");
  ok("with no other tab nothing is found", !none.found && !none.live);

  let aRetired = 0, bRetired = 0;
  const stopA = keepTabListed({ isLive: () => false, onRetire: () => { aRetired++; } }, "tab-a");
  const r1 = await relocate(500, "new");
  await wait(150);
  ok("an older tab that is not signed in is found, not live", r1.found && !r1.live);
  ok("and it is told to retire", aRetired === 1);
  const afterRetire = await relocate(120, "new");
  ok("a retired tab no longer answers", !afterRetire.found);

  const stopB = keepTabListed({ isLive: () => false, onRetire: () => { bRetired++; } }, "tab-b");
  const stopC = keepTabListed({ isLive: () => true, onRetire: () => { aRetired += 10; } }, "tab-c");
  const r2 = await relocate(500, "new");
  await wait(150);
  ok("with several older tabs, one signed in: found and live", r2.found && r2.live);
  ok("all of them are retired, each once", bRetired === 1 && aRetired === 11);
  stopA(); stopB(); stopC();

  let selfRetired = 0;
  const stopSelf = keepTabListed({ isLive: () => true, onRetire: () => { selfRetired++; } }, "tab-x");
  const alone = await relocate(150, "tab-x");
  ok("a tab never answers (or retires) itself", !alone.found && selfRetired === 0);
  stopSelf();

  let liveNow = false;
  const stopD = keepTabListed({ isLive: () => liveNow, onRetire: () => undefined }, "tab-d");
  liveNow = true;
  ok("the answer is read at the moment of the question (the tab signed in meanwhile)", (await relocate(500, "new")).live === true);
  stopD();

  // the pending question lives in sessionStorage, which Node does not have: nothing is kept, and nothing breaks
  rememberPending("manage pax directory", "498301");
  ok("without sessionStorage a pending question is simply not kept", readPending() === null);
  clearPending();
  const store: Record<string, string> = {};
  (globalThis as unknown as { sessionStorage: Storage }).sessionStorage = { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => { store[k] = v; }, removeItem: (k: string) => { delete store[k]; } } as unknown as Storage;
  rememberPending("add pax 5 for X at Y", "498301");
  const back = readPending();
  ok("a pending question comes back with its ticket", back?.question === "add pax 5 for X at Y" && back?.ticket === "498301");
  clearPending();
  ok("and is gone once asked", readPending() === null);
  store["is_launch_question_pending"] = JSON.stringify({ question: "old", ticket: null, at: 1 });
  ok("a pending question older than two minutes is dropped", readPending() === null);

  console.log(`tab take-over selftest: ${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
}
void main();
