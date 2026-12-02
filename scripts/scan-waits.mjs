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
//   node scripts/scan-waits.mjs            the table of every wait source, and what is not covered (exit 1 when something is)
import ts from "typescript";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { pathToFileURL } from "node:url";

export const SCOPE = ["src/tools", "src/components/tools"];
export const MESSAGE = "LoadingMessage";
/** Files that wait through another file's hook or component and do not draw the message themselves: each names the file that does (checked) and says why. */
export const ALLOWED = {
  "src/components/tools/ToolPanel.tsx": { via: "src/tools/converter/ConverterCard.tsx", why: "it asks for the currency rates with useRates and hands the state to the converter card, which draws the message in its result tile" },
};

const WAIT_CALLS = new Set(["fetch", "useLive", "dynamic", "lazy", "lazyComponent"]);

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
export function scanSource(text, name = "x.tsx", waitHooks = new Set()) {
  const sf = parse(text, name);
  const sources = [];
  const groups = [];
  const dynamicWithoutMessage = [];
  visit(sf, (n) => {
    if (!ts.isCallExpression(n)) return;
    const c = calleeName(n);
    const isImport = n.expression.kind === ts.SyntaxKind.ImportKeyword;
    const pos = n.getStart(), line = sf.getLineAndCharacterOfPosition(pos).line + 1;
    if (isImport) { sources.push({ kind: "import()", line, pos }); return; }
    if (c === "dynamic" || c === "lazy" || c === "lazyComponent") {
      sources.push({ kind: `${c}()`, line, pos });
      if (c === "dynamic") {
        const opts = n.arguments[1];
        const loading = opts && ts.isObjectLiteralExpression(opts) ? opts.properties.find((p) => p.name?.getText() === "loading") : null;
        if (!loading || !drawsMessage(loading)) dynamicWithoutMessage.push(line);
      }
      return;
    }
    if (c === "fetch") { sources.push({ kind: "fetch()", line, pos }); return; }
    if (c === "useLive" || waitHooks.has(c)) { sources.push({ kind: `${c}()`, line, pos }); groups.push(boundNames(n)); }
  });
  if (sources.length === 0) return { sources, covered: null, why: "" };
  // A file with no screen (.ts) cannot draw the message. The waits inside its exported hooks are shown by the files that call the hook (they are checked as waits of their own); a wait outside a hook has nobody to show it.
  if (!name.endsWith("x")) {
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
  const needsMessage = sources.some((s) => s.kind === "fetch()" || s.kind === "import()" || s.kind === "lazy()" || s.kind === "lazyComponent()");
  if (needsMessage && !message && !gate) problems.push(`it fetches or imports and never draws <${MESSAGE}>`);
  return { sources, covered: problems.length === 0, why: problems.join("; ") };
}

/** Reads the whole tree of the utilities: every file's wait sources and whether each is shown; and the files that wait but do not show it (after the allowed ones, each checked). */
export function scanTree(root = process.cwd(), scope = SCOPE) {
  const files = scope.flatMap((d) => walk(join(root, d))).map((p) => relative(root, p));
  const texts = new Map(files.map((f) => [f, readFileSync(join(root, f), "utf8")]));
  // the hook of the hooks: src/hooks/useLive.ts is outside the scope but it is the one every card calls
  const hookFiles = [...files.map((f) => [f, texts.get(f)]), ...["src/hooks/useLive.ts"].map((f) => [f, readFileSync(join(root, f), "utf8")])];
  const hooks = new Set(hookFiles.flatMap(([f, t]) => waitHooksOf(t, f)));
  const rows = files.map((f) => ({ file: f, ...scanSource(texts.get(f), f, hooks) })).filter((r) => r.sources.length > 0);
  const uncovered = [];
  for (const r of rows) {
    if (r.covered) continue;
    const allow = ALLOWED[r.file];
    const via = allow ? rows.find((x) => x.file === allow.via) : null;
    if (allow && (drawsMessage(parse(texts.get(allow.via) ?? "", allow.via)) || (via && via.covered))) { r.allowed = allow.why; continue; }
    uncovered.push(r);
  }
  return { rows, uncovered, hooks: [...hooks].sort() };
}

function main() {
  const { rows, uncovered, hooks } = scanTree();
  console.log(`Wait hooks found: ${hooks.join(", ")}\n`);
  for (const r of rows) console.log(`${r.covered ? "ok       " : r.allowed ? "allowed  " : "UNCOVERED"} ${r.file}  [${[...new Set(r.sources.map((s) => s.kind))].join(" ")}]${r.allowed ? "  via another file: " + r.allowed : ""}${r.why ? "  " + r.why : ""}`);
  console.log(`\n${rows.length} files wait; ${uncovered.length} do not show it.`);
  if (uncovered.length) process.exit(1);
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
