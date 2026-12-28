// src/lib/uploadPillFonts.selftest.ts
// Run (from the project root): npx tsx src/lib/uploadPillFonts.selftest.ts
// The shared upload pill's typeface (Inter 600, from the upload animation video I was given, my request 2026-12-28) is served from this app's own public/fonts/inter/, because the content security policy lets fonts come only from the app itself.
// The master files live once in dsp-shared; these copies must be byte for byte the same, so a font is changed in dsp-shared and copied, never edited here.

import { readFileSync } from "node:fs";
import { join } from "node:path";
const results = { pass: 0, fail: 0 };
const ok = (name: string, c: boolean) => { if (c) results.pass++; else { results.fail++; console.log(`FAIL ${name}`); } };
const done = () => { console.log(`${results.pass} passed, ${results.fail} failed`); if (results.fail) process.exitCode = 1; };

for (const f of ["inter-latin-600-normal.woff2", "OFL.txt"]) {
  const master = readFileSync(join(process.cwd(), "node_modules/dsp-shared/src/fonts/inter", f));
  const copy = readFileSync(join(process.cwd(), "public/fonts/inter", f));
  ok(`${f}: the shared master file is present`, master.length > 1000);
  ok(`${f}: this app's copy is byte for byte the shared master`, master.equals(copy));
}
done();
