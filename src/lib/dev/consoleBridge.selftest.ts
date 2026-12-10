// Run (from the project root): npx tsx --tsconfig tsconfig.selftest.json src/lib/dev/consoleBridge.selftest.ts
// The bridge itself (the browser script and the server half) is tested ONCE, in dsp-shared. This test covers only how THIS app mounts it.
import { readFileSync } from "fs";
import path from "path";

let pass = 0, fail = 0;
const ok = (name: string, cond: boolean, extra = "") => { if (cond) pass++; else { fail++; console.log(`FAIL ${name} ${extra}`); } };

const root = process.cwd();
const layout = readFileSync(path.join(root, "src/app/layout.tsx"), "utf8");
const route = readFileSync(path.join(root, "src/app/api/dev/console/route.ts"), "utf8");
const pkg = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8"));
ok("the layout adds the console bridge in development only, in <head> (production gets the error reporter instead)", /<head>[\s\S]{0,300}NODE_ENV === "development" \? CONSOLE_BRIDGE_SCRIPT : CLIENT_ERROR_SCRIPT/.test(layout));
ok("the route is the shared one, mounted", /createConsoleRoute\(\)/.test(route) && /dsp-shared\/devConsoleRoute/.test(route) && /export const POST/.test(route));
ok("npm run dev:log empties the browser log when the server starts", /: > \.browser-console\.log && next dev/.test(pkg.scripts["dev:log"]));
ok(".browser-console.log is git-ignored (*.log)", /^\*\.log$/m.test(readFileSync(path.join(root, ".gitignore"), "utf8")));
console.log(`consoleBridge selftest: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
