// scripts/scan-waits.mjs
//
// FINDS EVERY PLACE WHERE A UTILITY WAITS, BY READING THE CODE (not by hunting for slow ones by hand): a utility waits when its code asks for something that is not there yet, and a screen that waits must say so. I read every
// file of the utilities (src/tools and src/components/tools) as a syntax tree and list each WAIT SOURCE:
//   fetch(...)                          a request to the server
//   useLive(...)                        the live-card hook (src/hooks/useLive.ts), and any other hook of mine that asks (an exported `useX` whose body fetches or calls useLive, such as useRates)
//   dynamic(...), lazy(...), lazyComponent(...), import(...)      code that is fetched when it is first drawn
// and I check that the file SHOWS THE WAIT with the shared message (src/components/tools/LoadingMessage.tsx: "Loading . . ." in the middle, the dots hopping up and down), by one of these ways, each read from the tree:
//   * it draws <LiveGate> (which draws the message while its state is "loading"), and every useLive result of the file is named in a LiveGate `state` or in a condition whose branch draws <LoadingMessage>;
//   * it draws <LoadingMessage> in a branch controlled by what the hook gave (state or env), or after a dynamic import;
//   * for dynamic(...): its `loading` option draws <LoadingMessage>.
// A file that waits and does none of these is UNCOVERED. A file may be allowed only when it passes the wait to another file that shows it (ALLOWED below names that file, and I check the file really draws the message): so a new utility
// that fetches without showing "Loading . . ." fails the test (scripts/scan-waits.selftest.mjs).
// THE WHOLE APP (2 Dec 2026): the same reading is applied to the rest of the app (src/components, src/hooks, src/app, apart from the API routes), with the same rule and three more sources: useSWR(...) (the data hooks of the announcements,
// the circulars and the search), a raw <iframe src> (a PDF stands blank and white until it has loaded; <LoadingFrame> draws the message until then), and lazyComponent(...) (src/lib/ui/lazyLoad.tsx draws the message for every lazy piece,
// a window over the whole screen while it is open, and a piece that opts out with loading: "none" has to be allowed here with its reason). A file that waits for a read and does not draw the message is allowed only in ALLOWED_APP, with the reason
// written, and the list is kept short on purpose.
//   node scripts/scan-waits.mjs            the table of every wait source of the utilities and of the app, and what is not covered (exit 1 when something is)
import ts from "typescript";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { pathToFileURL } from "node:url";

export const SCOPE = ["src/tools", "src/components/tools"];
export const APP_SCOPE = ["src/components", "src/hooks", "src/app"];
export const MESSAGE = "LoadingMessage";
/** What the app (outside the utilities) is allowed to wait for without drawing the message in the same file: each with the reason. `via` names a file that must draw the message (checked). Fire-and-forget writes are not waits and need no entry. */
export const ALLOWED_APP = {
  "src/components/PeopleAndEvents.tsx": { via: "src/components/PeopleAndEvents.tsx", why: "the people lists wait in PeopleTab, a function of this same file that draws the message; the confetti is not a screen, so it opts out of the lazy message (loading: \"none\")" },
  "src/components/OmnibarModal.tsx": { via: "src/components/OmnibarModal.tsx", why: "the search results draw the message in this file; the written summary of a circular is drawn by CircularAnswerCard, which has its own 'Loading Summary . . .' card" },
  "src/components/HomePageClient.tsx": { why: "background: the new-circular badge appears when its answer arrives; no screen waits for it" },
  "src/components/HomepageNew.tsx": { why: "background: the new-circular badge appears when its answer arrives; the signed-in name has a small placeholder of its own" },
  "src/components/RecordsScopeBar.tsx": { why: "inline: the two lists of the scope bar say 'Loading the departments and designations' in their own line, inside a bar that is already drawn" },
  "src/components/AnnouncementModal.tsx": { why: "inline: the attachment's name and size arrive after the announcement is shown; the announcement itself is not waiting" },
  "src/components/EdsPdfButton.tsx": { why: "a click, not a screen: the PDF code is fetched after the button is pressed and the button shows its own busy wheel" },
  "src/components/PeopleCalendar.tsx": { why: "inline: the month grid is drawn at once and the holiday marks arrive; its parent draws the message for the whole calendar" },
  "src/components/CircularsModal.tsx": { via: "src/components/CircularsModal.tsx", why: "the circulars list draws the message while its data loads, and also while the list of years is still coming (no year is selected yet); the list of years is not a screen of its own" },
  "src/components/HolidayNotificationToast.tsx": { why: "background: a notice that appears (or not) as a toast over the page when its answer arrives; no screen waits for it" },
  "src/components/TopBar.tsx": { why: "background: it asks whether the password must be changed and opens that window if so; the lazy search window and guide are drawn with the message (src/lib/ui/lazyLoad.tsx)" },
  "src/app/nl2sql-lab/page.tsx": { why: "a developer test page, not part of the intranet's screens" },
};
/** Files that wait through another file's hook or component and do not draw the message themselves: each names the file that does (checked) and says why. */
export const ALLOWED = {
  "src/components/tools/ToolPanel.tsx": { via: "src/tools/converter/ConverterCard.tsx", why: "it asks for the currency rates with useRates and hands the state to the converter card, which draws the message in its result tile" },
};

const WAIT_CALLS = new Set(["fetch", "useLive", "useSWR", "useSWRInfinite", "dynamic", "lazy", "lazyComponent"]);

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(tsx?|jsx?)$/.test(name) && !/\.selftest\.[a-z]+$/.test(name) && !/\.d\.ts$/.test(name)) out.push(p);
  }
  return out;
}

const parse = (text, name) => ts.createSourceFile(name, text, ts.ScriptTarget.Latest, true, name.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
const calleeName = (call) => (ts.isIdentifier(call.expression) ? call.expression.text : ts.isPropertyAccessExpression(call.expression) ? call.expression.name.text : "");
const visit = (node, f) => { f(node); ts.forEachChild(node, (c) => visit(c, f)); };
const drawsMessage = (node) => { let found = false; visit(node, (n) => { if ((ts.isJsxSelfClosingElement(n) || ts.isJsxOpeningElement(n)) && n.tagName.getText() === MESSAGE) found = true; }); return found; };
const drawsGate = (sf) => { let found = false; visit(sf, (n) => { if ((ts.isJsxSelfClosingElement(n) || ts.isJsxOpeningElement(n)) && n.tagName.getText() === "LiveGate") found = true; }); return found; };

/** The names of the exported hooks of a source file that ask for something (their body fetches, calls useLive or imports code). */
export function waitHooksOf(text, name = "x.ts") {
  const sf = parse(text, name);
  const hooks = [];
  const asks = (node) => { let a = false; visit(node, (n) => { if (ts.isCallExpression(n) && (WAIT_CALLS.has(calleeName(n)) || n.expression.kind === ts.SyntaxKind.ImportKeyword)) a = true; }); return a; };
  visit(sf, (n) => {
    if (ts.isFunctionDeclaration(n) && n.name && /^use[A-Z]/.test(n.name.text) && n.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword) && asks(n)) hooks.push(n.name.text);
    if (ts.isVariableStatement(n) && n.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword)) for (const d of n.declarationList.declarations) if (ts.isIdentifier(d.name) && /^use[A-Z]/.test(d.name.text) && d.initializer && asks(d.initializer)) hooks.push(d.name.text);
  });
  return hooks;
}

/** The names a useLive call's result is bound to: `const { state, env } = useLive()` gives state and env; `const stops = useLive()` gives stops. */
function boundNames(call) {
  const d = call.parent;
  if (!ts.isVariableDeclaration(d)) return [];
  if (ts.isIdentifier(d.name)) return [d.name.text];
  return d.name.elements.map((e) => (ts.isIdentifier(e.name) ? e.name.text : "")).filter(Boolean);
}

/**
 * Reads one file and says what it waits for and whether it shows the wait.
 * Returns { sources: [{ kind, line }], covered, why } (covered is null when the file waits for nothing).
 */
export function scanSource(text, name = "x.tsx", waitHooks = new Set(), opts = {}) {
  const strictTs = opts.strictTs !== false;
  const sf = parse(text, name);
  const sources = [];
  const groups = [];
  const dynamicWithoutMessage = [];
  visit(sf, (n) => {
    if (!ts.isCallExpression(n)) return;
    const c = calleeName(n);
    const isImport = n.expression.kind === ts.SyntaxKind.ImportKeyword;
    const pos = n.getStart(), line = sf.getLineAndCharacterOfPosition(pos).line + 1;
    if (isImport) {
      // the loader of a lazy piece (`const loadX = () => import(...)`, or an arrow passed to lazyComponent / dynamic) is the piece's own business: lazyLoad.tsx draws the message for it
      let a = n.parent, loader = false;
      while (a && !loader) {
        if ((ts.isArrowFunction(a) || ts.isFunctionExpression(a)) && a.parent) {
          if (ts.isVariableDeclaration(a.parent) && /^load[A-Z]/.test(a.parent.name.getText())) loader = true;
          if (ts.isCallExpression(a.parent) && ["lazyComponent", "dynamic", "lazy"].includes(calleeName(a.parent))) loader = true;
        }
        a = a.parent;
      }
      if (!loader) sources.push({ kind: "import()", line, pos });
      return;
    }
    if (c === "dynamic" || c === "lazy" || c === "lazyComponent") {
      sources.push({ kind: `${c}()`, line, pos });
      if (c === "lazyComponent") {
        const o = n.arguments[3];
        const none = o && ts.isObjectLiteralExpression(o) ? o.properties.find((p) => p.name?.getText() === "loading" && /["']none["']/.test(p.getText())) : null;
        if (none) sources.push({ kind: "lazyComponent(loading none)", line, pos });
      }
      if (c === "dynamic") {
        const opts = n.arguments[1];
        const loading = opts && ts.isObjectLiteralExpression(opts) ? opts.properties.find((p) => p.name?.getText() === "loading") : null;
        if (!loading || !drawsMessage(loading)) dynamicWithoutMessage.push(line);
      }
      return;
    }
    if (c === "fetch") {
      // a request that WRITES (a method other than GET) or that is let go (keepalive) is not something a screen waits to be filled by: a button says it is busy, nothing is blank. Only a read is a wait.
      const init = n.arguments[1];
      const prop = (k) => (init && ts.isObjectLiteralExpression(init) ? init.properties.find((p) => p.name?.getText() === k) : null);
      const method = prop("method");
      const write = (method && !/^["'`]GET["'`]$/i.test(method.initializer?.getText() ?? "")) || prop("keepalive");
      sources.push({ kind: write ? "fetch(write)" : "fetch()", line, pos });
      return;
    }
    if (c === "useLive" || c === "useSWR" || c === "useSWRInfinite" || waitHooks.has(c)) { sources.push({ kind: `${c}()`, line, pos }); groups.push(boundNames(n)); }
  });
  // a raw <iframe src=...> (a PDF) is blank until it has loaded: it needs an onLoad and a message
  const rawFrames = [];
  visit(sf, (n) => {
    if ((ts.isJsxSelfClosingElement(n) || ts.isJsxOpeningElement(n)) && n.tagName.getText() === "iframe" && n.attributes.properties.some((p) => ts.isJsxAttribute(p) && p.name.getText() === "src")) {
      const pos = n.getStart(), line = sf.getLineAndCharacterOfPosition(pos).line + 1;
      sources.push({ kind: "iframe", line, pos });
      rawFrames.push(n.attributes.properties.some((p) => ts.isJsxAttribute(p) && p.name.getText() === "onLoad"));
    }
  });
  if (sources.every((x) => x.kind === "fetch(write)")) return { sources, covered: null, why: "" };
  if (sources.length === 0) return { sources, covered: null, why: "" };
  // A file with no screen (.ts) cannot draw the message. The waits inside its exported hooks are shown by the files that call the hook (they are checked as waits of their own); a wait outside a hook has nobody to show it.
  if (!name.endsWith("x")) {
    // outside the utilities a .ts file (a data hook, a list of lazy pieces) draws nothing and its callers are checked: only a lazy piece or a hook is expected there
    if (!strictTs) return { sources, covered: true, why: "" };
    const ranges = [];
    visit(sf, (n) => {
      const exp = (m) => m?.some((x) => x.kind === ts.SyntaxKind.ExportKeyword);
      if (ts.isFunctionDeclaration(n) && n.name && /^use[A-Z]/.test(n.name.text) && exp(n.modifiers)) ranges.push([n.getStart(), n.getEnd()]);
      if (ts.isVariableStatement(n) && exp(n.modifiers)) for (const d of n.declarationList.declarations) if (ts.isIdentifier(d.name) && /^use[A-Z]/.test(d.name.text)) ranges.push([d.getStart(), d.getEnd()]);
    });
    const loose = sources.filter((s) => !ranges.some(([a, b]) => a <= s.pos && s.pos <= b));
    return loose.length ? { sources, covered: false, why: `${loose.map((x) => x.kind + " at line " + x.line).join(", ")} is outside an exported hook, so no screen can show the wait` } : { sources, covered: true, why: "" };
  }
  const gate = drawsGate(sf), message = drawsMessage(sf);
  // a condition that mentions what a hook gave, and whose branch draws the message or the gate
  const guarded = (names) => {
    let ok = false;
    visit(sf, (n) => {
      let test = null, branch = null;
      if (ts.isIfStatement(n)) { test = n.expression; branch = n.thenStatement; }
      else if (ts.isConditionalExpression(n)) { test = n.condition; branch = n; }
      else if (ts.isBinaryExpression(n) && n.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken) { test = n.left; branch = n.right; }
      if (!test || !branch) return;
      const t = test.getText();
      if (names.some((x) => new RegExp(`\\b${x}\\b`).test(t)) && drawsMessage(branch)) ok = true;
    });
    return ok;
  };
  const gateNamed = (names) => { let ok = false; visit(sf, (n) => { if ((ts.isJsxOpeningElement(n) || ts.isJsxSelfClosingElement(n)) && n.tagName.getText() === "LiveGate") { const st = n.attributes.properties.find((p) => ts.isJsxAttribute(p) && p.name.getText() === "state"); if (st && names.some((x) => new RegExp(`\\b${x}\\b`).test(st.getText()))) ok = true; } }); return ok; };
  const problems = [];
  if (dynamicWithoutMessage.length) problems.push(`dynamic() at line ${dynamicWithoutMessage.join(", ")} has no loading option that draws <${MESSAGE}>`);
  // each call of a hook that waits is checked by itself: what IT gave must be named in a gate or in a condition that draws the message
  for (const g of groups) {
    if (g.length === 0) problems.push("a hook that waits is called and its result is not kept, so nothing can show the wait");
    else if (!(gate && gateNamed(g)) && !guarded(g)) problems.push(`what the hook gave (${g.join(", ")}) is not used by a <LiveGate state> or a condition that draws <${MESSAGE}>`);
  }
  // (a lazyComponent / dynamic piece is shown by lazyLoad.tsx or by its own loading option: checked above and in the test)
  const needsMessage = sources.some((s) => s.kind === "fetch()" || s.kind === "import()" || s.kind === "lazy()" || s.kind === "iframe");
  if (needsMessage && !message && !gate) problems.push(`it fetches, imports or opens a frame and never draws <${MESSAGE}>`);
  if (rawFrames.some((hasLoad) => !hasLoad)) problems.push("an <iframe src> has no onLoad, so nothing says when it has loaded (use <LoadingFrame>)");
  if (sources.some((s) => s.kind === "lazyComponent(loading none)")) problems.push('a lazy piece opts out of the loading message (loading: "none")');
  return { sources, covered: problems.length === 0, why: problems.join("; ") };
}

/** Reads the whole tree of the utilities: every file's wait sources and whether each is shown; and the files that wait but do not show it (after the allowed ones, each checked). */
export function scanTree(root = process.cwd(), scope = SCOPE, allowedMap = ALLOWED, strictTs = true) {
  const files = scope.flatMap((d) => walk(join(root, d))).map((p) => relative(root, p));
  const texts = new Map(files.map((f) => [f, readFileSync(join(root, f), "utf8")]));
  // the hook of the hooks: src/hooks/useLive.ts is outside the scope but it is the one every card calls
  const hookFiles = [...files.map((f) => [f, texts.get(f)]), ...["src/hooks/useLive.ts"].map((f) => [f, readFileSync(join(root, f), "utf8")])];
  const hooks = new Set(hookFiles.flatMap(([f, t]) => waitHooksOf(t, f)));
  const rows = files.map((f) => ({ file: f, ...scanSource(texts.get(f), f, hooks, { strictTs }) })).filter((r) => r.sources.length > 0);
  const uncovered = [];
  for (const r of rows) {
    if (r.covered !== false) continue;
    const allow = allowedMap[r.file];
    // an allowance with a `via` file counts only when that file really draws the message; one without says why no screen waits (background, inline, a click) and is shown in the table
    const ok = allow && (!allow.via || drawsMessage(parse(texts.get(allow.via) ?? readFileSync(join(root, allow.via), "utf8"), allow.via)));
    if (ok) { r.allowed = allow.why; continue; }
    uncovered.push(r);
  }
  return { rows, uncovered, hooks: [...hooks].sort() };
}

function show(title, tree) {
  console.log(`${title}\n`);
  for (const r of tree.rows) console.log(`${r.covered === null ? "write     " : r.covered ? "ok        " : r.allowed ? "allowed   " : "UNCOVERED "} ${r.file}  [${[...new Set(r.sources.map((s) => s.kind))].join(" ")}]${r.allowed ? "  allowed: " + r.allowed : ""}${r.why ? "  " + r.why : ""}`);
  console.log(`\n${tree.rows.length} files wait or write; ${tree.uncovered.length} do not show the wait.\n`);
}

/** The utilities (strict) and then the rest of the app (src/components, src/hooks, src/app apart from the API routes). */
export function scanApp(root = process.cwd()) {
  const t = scanTree(root, APP_SCOPE, ALLOWED_APP, false);
  t.rows = t.rows.filter((r) => !r.file.startsWith("src/app/api/") && !r.file.startsWith("src/components/tools/"));
  t.uncovered = t.uncovered.filter((r) => !r.file.startsWith("src/app/api/") && !r.file.startsWith("src/components/tools/"));
  return t;
}

function main() {
  const u = scanTree();
  show(`THE UTILITIES. Wait hooks found: ${u.hooks.join(", ")}`, u);
  const a = scanApp();
  show("THE REST OF THE APP", a);
  if (u.uncovered.length || a.uncovered.length) process.exit(1);
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
