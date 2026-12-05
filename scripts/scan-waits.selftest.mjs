// Run (from the project root): node scripts/scan-waits.selftest.mjs
// Checks the scanner that finds every place a utility waits (scripts/scan-waits.mjs): on small sources made for the test (what it counts as a wait, what counts as showing it, what does not), and then on the REAL utilities: every
// file that fetches, asks a hook, or loads code when first drawn must show the shared "Loading . . ." message. This is the test that fails the day a new utility waits and says nothing.
import { readFileSync } from "node:fs";
import { ALLOWED, ALLOWED_APP, scanApp, scanSource, scanTree, waitHooksOf } from "./scan-waits.mjs";

let pass = 0, fail = 0;
const ok = (name, c, d = "") => { if (c) pass++; else { fail++; console.log("FAIL", name, d); } };
const hooks = new Set(["useRates"]);
const scan = (text, name = "x.tsx") => scanSource(text, name, hooks);

// ---- what is a wait
ok("a file that waits for nothing has nothing to show", scan("export const A = () => <p>hi</p>;").covered === null);
ok("fetch, useLive, dynamic, lazyComponent, a dynamic import and a hook of mine that asks are all waits", ["fetch('/a')", "useLive('/a')", "dynamic(() => import('./x'))", "lazyComponent(() => import('./x'), 'X')", "useRates(true)"].every((c) => scan(`const a = ${c};`).sources.length > 0) && scan("const m = await import('./x');").sources[0].kind === "import()");
ok("the hooks that ask are found by their bodies: an exported use… that fetches, or calls useLive, is one; one that only computes is not", JSON.stringify(waitHooksOf("export function useA(){ return fetch('/x'); } export const useB = () => useLive('/y'); export function useC(){ return 1 + 1; } function useD(){ fetch('/z'); }")) === '["useA","useB"]');

// ---- what shows it
const live = (body) => `import { useLive } from "@/hooks/useLive"; import { LiveGate } from "./LivePieces"; ${body}`;
ok("a card that asks with useLive and draws <LiveGate state={state}> shows the wait", scan(live('export function C(){ const { state, env, error, reload } = useLive("/api/live/x"); return <LiveGate state={state} error={error} reload={reload} what="x">{env && <p/>}</LiveGate>; }')).covered === true);
ok("a card that asks with useLive and draws nothing for the wait does not", scan(live('export function C(){ const { state, env } = useLive("/api/live/x"); return env ? <p/> : null; }')).covered === false);
ok("a card that draws <LiveGate> for one hook but leaves a second hook's result unused does not (the check is per hook result, not per file)", scan(live('export function C(){ const a = useLive("/a"); const b = useLive("/b"); return <LiveGate state={a.state} error="" reload={() => {}} what="a"><p>{b.env?.data}</p></LiveGate>; }')).covered === false);
ok("a branch that draws <LoadingMessage> when the hook says loading, or when its answer is missing, shows the wait (&&, ?:, and an early return)", [
  'export function C(){ const r = useLive("/a"); return <div>{r.state === "loading" && <LoadingMessage />}</div>; }',
  'export function C(){ const { state } = useLive("/a"); return state === "loading" ? <LoadingMessage /> : <p/>; }',
  'export function C(){ const { env } = useLive("/a"); if (!env) { return <LoadingMessage />; } return <p/>; }',
].every((b) => scan(live(b)).covered === true));
ok("a branch that draws something else for the wait (a spinner, a grey box) does not count", scan(live('export function C(){ const r = useLive("/a"); return <div>{r.state === "loading" && <p className="animate-pulse"/>}</div>; }')).covered === false);
ok("a hook called and not kept cannot show anything", scan(live('export function C(){ useLive("/a"); return <LoadingMessage />; }')).covered === false);
ok("a file that fetches and never draws the message does not show the wait; one that draws it does", scan("export function C(){ fetch('/a'); return <p/>; }").covered === false && scan('export function C(){ fetch("/a"); return <LoadingMessage />; }').covered === true);
ok("a card fetched when drawn (dynamic) must give a loading option that draws the message: none, or another thing, does not count", scan("const C = dynamic(() => import('./C'), { ssr: false });").covered === false && scan("const C = dynamic(() => import('./C'), { loading: () => <div className='animate-pulse' /> });").covered === false && scan("const C = dynamic(() => import('./C'), { loading: () => <LoadingMessage label='x' /> });").covered === true);
ok("a file with no screen (.ts) is covered when its waits are inside an exported hook (the callers show them) and not when a wait stands outside one", scan("export function useA(){ return fetch('/x'); }", "a.ts").covered === true && scan("export async function load(){ return fetch('/x'); }", "a.ts").covered === false);

// ---- the rest of the app: more sources
ok("a data hook of SWR is a wait: its result must be named in a condition that draws the message", scan('export function C(){ const { data, isLoading } = useSWR("/a"); return <div>{isLoading && <LoadingMessage />}{data}</div>; }').covered === true && scan('export function C(){ const { data } = useSWR("/a"); return <div>{data}</div>; }').covered === false);
ok("a raw <iframe src> is a wait: it needs an onLoad and the message; <LoadingFrame> in its place is not a raw frame", scan('export function C(){ return <iframe src="/a.pdf" />; }').covered === false && scan('export function C(){ return <div><LoadingMessage /><iframe src="/a.pdf" onLoad={() => {}} /></div>; }').covered === true && scan('export function C(){ return <LoadingFrame src="/a.pdf" />; }').covered === null);
ok("the loader of a lazy piece (const loadX = () => import(...), or an arrow handed to lazyComponent) is not a wait of its own; an import() in a handler is", scan('const loadX = () => import("./X"); export const X = lazyComponent(loadX, "X");', "x.ts").sources.every((s) => s.kind === "lazyComponent()") && scan('export function B(){ return <button onClick={async () => { await import("./y"); }} />; }').sources.some((s) => s.kind === "import()"));
ok("a lazy piece that opts out of the message (loading: \"none\") is a problem unless the file is allowed", scan('const C = lazyComponent(() => import("./C"), "C", "idle", { loading: "none" }); export const D = () => <C />;').covered === false && scan('const C = lazyComponent(() => import("./C"), "C", "idle", { label: "x" }); export const D = () => <C />;').covered === true);
ok("a write (a POST, a DELETE, a keepalive) is not a wait: a file with only writes has nothing to show", scan('export async function f(){ await fetch("/a", { method: "POST" }); await fetch("/b", { method: "DELETE" }); fetch("/c", { keepalive: true }); }').covered === null && scan('export function C(){ fetch("/a", { method: "GET" }); return <p/>; }').covered === false);

// ---- the real utilities
const tree = scanTree();
ok("the scan finds the utilities that wait: more than twenty files, among them the news card, the weather card, the railway tabs, the document viewer and the cards fetched when drawn (steel, pincode, DSP story)", tree.rows.length > 20 && ["src/components/tools/live/NewsCard.tsx", "src/tools/weather/WeatherCard.tsx", "src/tools/railway/KolkataPanel.tsx", "src/tools/dsphistory/DocViewer.tsx", "src/tools/steel/ui.tsx", "src/tools/pincode/ui.tsx", "src/tools/dsphistory/ui.tsx", "src/tools/converter/useRates.ts"].every((f) => tree.rows.some((r) => r.file === f)), tree.rows.map((r) => r.file).join());
ok("EVERY file of the utilities that waits shows the wait with the shared message (this fails when a new utility fetches and says nothing)", tree.uncovered.length === 0, tree.uncovered.map((r) => `${r.file}: ${r.why}`).join(" | "));
ok("the files allowed to pass the wait on name a file that really draws the message, and are few", Object.values(ALLOWED).every((a) => /<LoadingMessage/.test(readFileSync(a.via, "utf8"))) && Object.keys(ALLOWED).length <= 2);
ok("the live-card gate itself draws the message while it loads (the 14 cards that use it depend on that)", /export function LiveGate[\s\S]*?state === "loading"[\s\S]*?<LoadingMessage/.test(readFileSync("src/components/tools/live/LivePieces.tsx", "utf8")));
ok("no card is drawn by a pulse or a spinner any more", ["src/tools", "src/components/tools"].every(() => tree.rows.every((r) => !/animate-pulse|Loader2/.test(readFileSync(r.file, "utf8")) || r.file.endsWith("LoadingMessage.tsx"))));

// ---- the real app
const app = scanApp();
ok("the rest of the app is read too: more than twenty files that wait or write, among them the announcements, the circulars, the calendar, the search window, the top bar and the admin panels", app.rows.length > 20 && ["src/components/Announcements.tsx", "src/components/CircularsModal.tsx", "src/components/PeopleAndEvents.tsx", "src/components/OmnibarModal.tsx", "src/components/TopBar.tsx", "src/components/EmployeeAdminPanel.tsx", "src/components/managementPanels.ts"].every((f) => app.rows.some((r) => r.file === f)), app.rows.map((r) => r.file).join());
ok("EVERY screen of the rest of the app that waits for a read shows the wait with the shared message, or is allowed with its reason (this fails the day a new window, panel, list or PDF frame waits and says nothing)", app.uncovered.length === 0, app.uncovered.map((r) => `${r.file}: ${r.why}`).join(" | "));
ok("the app's allowances are few, each has a reason of some length, and one that names a file names one that really draws the message", Object.keys(ALLOWED_APP).length <= 14 && Object.values(ALLOWED_APP).every((a) => a.why.length > 40 && (!a.via || /<LoadingMessage/.test(readFileSync(a.via, "utf8")))));
ok("the lazy loader draws the message for every lazy piece (a panel in its place; a window over the whole screen while it is open), and the confetti alone opts out", (() => { const l = readFileSync("src/lib/ui/lazyLoad.tsx", "utf8"); return /<LoadingMessage label=\{label\} \/>/.test(l) && /<LoadingOverlay label=\{label\} \/>/.test(l) && /open && !arrived/.test(l); })() && ["src/components/TopBar.tsx"].every((f) => (readFileSync(f, "utf8").match(/openProp: "isOpen"/g) ?? []).length === 2) && (readFileSync("src/components/PeopleAndEvents.tsx", "utf8").match(/loading: "none"/g) ?? []).length === 1);
ok("the two PDF frames of the announcements use <LoadingFrame>, and no raw <iframe src> is left in the app outside it", ["src/components/AnnouncementFile.tsx", "src/components/AnnouncementPdfViewer.tsx"].every((f) => /<LoadingFrame/.test(readFileSync(f, "utf8")) && !/<iframe/.test(readFileSync(f, "utf8"))));

console.log(`scan-waits: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
