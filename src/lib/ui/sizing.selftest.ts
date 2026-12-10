// Run (from the project root): npx tsx --tsconfig tsconfig.selftest.json src/lib/ui/sizing.selftest.ts
// THE RULE OF ALL THREE APPS: every size is rem (or a share of the screen), so the whole interface scales together from the root font size (dsp-shared/src/sizeScale.css) and a laptop, a 24-inch monitor and anything bigger look the same, in proportion.
// The scan (what counts as a fixed px size) is dsp-shared/sizingGuard, tested there. Allowed: 1px hairlines and media-query breakpoints.
import { readFileSync } from "node:fs";
import { filesUnder, pxOffenders } from "dsp-shared/sizingGuard";

let pass = 0, fail = 0;
const ok = (name: string, cond: boolean, extra = "") => { if (cond) pass++; else { fail++; console.log(`FAIL ${name} ${extra}`); } };

const files = filesUnder(["src"], /\.(css|tsx|ts)$/);
ok("the guard found the stylesheet, the pages and the components", files.length > 300 && files.some((f) => f.endsWith("globals.css")), String(files.length));
const offenders = pxOffenders(files, { allow: [/--breakpoint/, /@media/] });
ok("no stylesheet, page, component or tool uses a fixed px size (only 1px hairlines)", offenders.length === 0, offenders.slice(0, 8).join("; "));

const css = readFileSync("src/app/globals.css", "utf8");
ok("the root size and the text scale come from dsp-shared, with no copy of the root size in the app", /sizeScale\.css/.test(css) && !/html\s*\{\s*font-size/.test(css));
const scale = readFileSync("node_modules/dsp-shared/src/sizeScale.css", "utf8");
ok("the shared root size is the fluid clamp in rem times the one text scale", /html\s*\{\s*font-size:\s*calc\(clamp\(1\.0625rem,\s*1vw,\s*2rem\)\s*\*\s*var\(--size-scale\)\);\s*\}/.test(scale) && /--size-scale:\s*0\.95/.test(scale));

console.log(`sizing selftest: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
