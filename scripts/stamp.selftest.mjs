// Run (from the project root): node scripts/stamp.selftest.mjs
// Checks the three "last modified" stamps (scripts/stamp.mjs): which area a file belongs to, how git's list of edited files is read, how a time is written, and, in a throw-away git repository made for the test, that a stamp follows
// the files that are EDITED (not the ones a commit or a pull touched), that the stamp file and the developer reference never move the codebase's stamp, that a removed file counts, and that the API doc says when the code is newer than it.
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, unlinkSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { areasOf, parseStatus, STAMP_FILE, textOf, work } from "./stamp.mjs";

let pass = 0, fail = 0;
const ok = (name, c, d = "") => { if (c) pass++; else { fail++; console.log("FAIL", name, d); } };

// ---- which area
ok("a source file is the codebase only; the guide's own files are the codebase and the user manual; a guide's self-test is only the codebase", JSON.stringify(areasOf("src/lib/x.ts")) === '["codebase"]' && JSON.stringify(areasOf("src/lib/help/utilityServices.ts")) === '["codebase","userManual"]' && JSON.stringify(areasOf("src/components/HelpManualModal.tsx")) === '["codebase","userManual"]' && JSON.stringify(areasOf("src/components/help/EdsTab.tsx")) === '["codebase","userManual"]' && JSON.stringify(areasOf("src/lib/help/quickReference.selftest.ts")) === '["codebase"]' && JSON.stringify(areasOf("src/components/HelpManualModal.selftest.tsx")) === '["codebase"]');
ok("the developer reference is the API doc and not the codebase; the stamp file is none of the three", JSON.stringify(areasOf("developer-docs/data/index.json")) === '["apiDoc"]' && areasOf(STAMP_FILE).length === 0);

// ---- git's list
const z = " M src/a.ts\0?? src/new.ts\0R  src/renamed.ts\0src/old.ts\0 D src/gone.ts\0";
const st = parseStatus(z);
ok("git's list is read: an edited file, a new one, a renamed one (its old name is skipped), a removed one marked gone", st.map((f) => f.path).join() === "src/a.ts,src/new.ts,src/renamed.ts,src/gone.ts" && st[3].gone === true && st[0].gone === false, JSON.stringify(st));

// ---- the words
ok("a time is written in Indian time: 30 Nov 2026, 6:27 PM IST", textOf(Date.parse("2026-11-30T12:57:00Z")) === "30 Nov 2026, 6:27 PM IST" && textOf(Date.parse("2026-11-30T18:35:00Z")) === "1 Dec 2026, 12:05 AM IST", textOf(Date.parse("2026-11-30T12:57:00Z")));

// ---- in a throw-away repository
const root = mkdtempSync(join(tmpdir(), "stamp-test-"));
const g = (...a) => execFileSync("git", ["-C", root, "-c", "user.name=t", "-c", "user.email=t@t", ...a], { encoding: "utf8" });
const put = (p, text = "x") => { mkdirSync(join(root, p, ".."), { recursive: true }); writeFileSync(join(root, p), text); };
const at = (p, iso) => { const t = new Date(iso); utimesSync(join(root, p), t, t); };
try {
  g("init", "-q");
  put("src/x.ts"); put("src/lib/help/guide.ts"); put("developer-docs/data/index.json", JSON.stringify({ meta: { generated: "2026-11-30T10:00:00.000Z" } }));
  g("add", "-A"); g("commit", "-q", "-m", "first");
  const first = work(root);
  ok("with nothing edited and no stamp file yet, the stamps are the last commit's time (not the files' time), and the API doc's is the time in its index", first.stamps.codebase.latest === "(last commit)" && first.stamps.userManual.latest === "(last commit)" && first.stamps.apiDoc.modified === "2026-11-30T10:00:00.000Z", JSON.stringify(first.stamps));
  writeFileSync(join(root, STAMP_FILE), JSON.stringify(first.stamps));
  // a pull touches every file but edits none: nothing moves
  at("src/x.ts", "2030-01-01T00:00:00Z"); at("src/lib/help/guide.ts", "2030-01-01T00:00:00Z");
  ok("files that are not edited (a pull, a checkout) do not move a stamp, however new their time", JSON.stringify(work(root).stamps.codebase) === JSON.stringify(first.stamps.codebase));
  // an edit of a code file moves the codebase only
  put("src/x.ts", "changed"); at("src/x.ts", "2031-02-03T04:05:00Z");
  let w = work(root);
  ok("editing a code file moves the codebase stamp (to that file's time, naming it) and not the manual's", w.stamps.codebase.modified === "2031-02-03T04:05:00.000Z" && w.stamps.codebase.latest === "src/x.ts" && w.stamps.userManual.modified === first.stamps.userManual.modified, JSON.stringify(w.stamps));
  ok("it says the codebase stamp is out of date (the file is newer than the stored one) and that the API doc is older than the code", w.problems.some((p) => p.startsWith("codebase:")) && w.problems.some((p) => p.startsWith("apiDoc:")), w.problems.join(" | "));
  // an edit of a guide file moves both
  put("src/lib/help/guide.ts", "changed"); at("src/lib/help/guide.ts", "2031-02-03T05:00:00Z");
  w = work(root);
  ok("editing a file of the guide moves the user manual's stamp and the codebase's, the newest being the codebase's", w.stamps.userManual.modified === "2031-02-03T05:00:00.000Z" && w.stamps.userManual.latest === "src/lib/help/guide.ts" && w.stamps.codebase.modified === "2031-02-03T05:00:00.000Z", JSON.stringify(w.stamps));
  // the self-test of the guide is not the guide
  put("src/lib/help/guide.selftest.ts", "t"); at("src/lib/help/guide.selftest.ts", "2032-01-01T00:00:00Z");
  w = work(root);
  ok("a self-test of the guide moves the codebase and not the manual", w.stamps.codebase.modified === "2032-01-01T00:00:00.000Z" && w.stamps.userManual.modified === "2031-02-03T05:00:00.000Z", JSON.stringify(w.stamps));
  // the stamp file and the developer reference never move the codebase
  put(STAMP_FILE, "{}"); put("developer-docs/data/other.json", "z"); at(STAMP_FILE, "2040-01-01T00:00:00Z"); at("developer-docs/data/other.json", "2040-01-01T00:00:00Z");
  w = work(root);
  ok("the stamp file and the developer reference do not move the codebase's stamp (or the manual's)", w.stamps.codebase.modified === "2032-01-01T00:00:00.000Z" && w.stamps.userManual.modified === "2031-02-03T05:00:00.000Z", JSON.stringify(w.stamps));
  // a removed file counts by its folder
  g("add", "-A"); g("commit", "-q", "-m", "second");
  writeFileSync(join(root, STAMP_FILE), JSON.stringify(work(root).stamps));
  unlinkSync(join(root, "src/x.ts")); at("src", "2050-06-07T08:09:00Z");
  w = work(root);
  ok("a removed file counts as an edit, at the time of its folder", w.stamps.codebase.modified === "2050-06-07T08:09:00.000Z", JSON.stringify(w.stamps.codebase));
  // a clean tree with a stored stamp: unchanged and up to date (apart from the API doc being older than the code, which only npm run docs:api cures)
  g("checkout", "-q", "--", "src/x.ts");
  writeFileSync(join(root, STAMP_FILE), JSON.stringify(w.stamps));
  ok("the stored stamp is kept when the tree is clean again", JSON.stringify(work(root).stamps.codebase) === JSON.stringify(w.stamps.codebase));
} finally {
  rmSync(root, { recursive: true, force: true });
}

console.log(`stamp: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
