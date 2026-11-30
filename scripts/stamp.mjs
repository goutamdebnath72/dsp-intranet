// scripts/stamp.mjs
//
// THE THREE "LAST MODIFIED" STAMPS, IN ONE PLACE: LAST_MODIFIED.json at the root of the project. It says, to the minute and in Indian time, when the three things the owner follows were last changed:
//   codebase    the whole project (everything git knows, except the developer reference and the stamp file itself);
//   userManual  the guide of the search bar (src/components/HelpManualModal.tsx, src/components/help, src/lib/help; their self-tests are not the guide);
//   apiDoc      the developer reference (developer-docs/), which is the time `npm run docs:api` built it.
//   npm run stamp         writes the file (it also runs at both ends of `npm run docs:api`)
//   npm run stamp:show    prints the three stamps and says whether they are up to date; it writes nothing and exits 1 when they are not
// HOW A STAMP IS WORKED OUT: a stamp is the newest modification time of the files that were EDITED since the last commit (git says which: changed, new, or removed; a removed file counts by its folder's time). When nothing is edited the
// stamp is left as it is: a commit or a pull does not make the files "modified" again, and a pull cannot move a stamp forward by touching every file. The very first time (no file yet) the last commit's time is used.
// The API doc is different: it is a build, so its stamp is the time recorded inside it (developer-docs/data/index.json, meta.generated). Because it reads the code and the self-tests, `stamp:show` also says when the code is newer than it.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import { DateTime } from "luxon";

export const STAMP_FILE = "LAST_MODIFIED.json";
const ZONE = "Asia/Kolkata";

/** Which of the three a file belongs to: the developer reference is the API doc and nothing else; the stamp file is none; the guide's own files are the manual (and, being part of the project, the codebase too). */
export function areasOf(path) {
  if (path === STAMP_FILE) return [];
  if (path.startsWith("developer-docs/")) return ["apiDoc"];
  const manual = (path === "src/components/HelpManualModal.tsx" || path.startsWith("src/components/help/") || path.startsWith("src/lib/help/")) && !/\.selftest\.[a-z]+$/.test(path);
  return manual ? ["codebase", "userManual"] : ["codebase"];
}

/** The words for a time: "30 Nov 2026, 5:42 pm IST" (Indian time, as everything else in the app). */
export const textOf = (ms) => DateTime.fromMillis(ms, { zone: ZONE }).toFormat("d LLL yyyy, h:mm a") + " IST";

/** The files git reports as edited, from `git status --porcelain=v1 -z` output: each with its path and whether it is gone. */
export function parseStatus(z) {
  const parts = z.split("\0");
  const out = [];
  for (let i = 0; i < parts.length; i++) {
    const e = parts[i];
    if (e.length < 4) continue;
    const xy = e.slice(0, 2), path = e.slice(3);
    out.push({ path, gone: xy.includes("D") });
    if (xy.includes("R") || xy.includes("C")) i++; // the entry after a rename is the old name: its removal is the same change
  }
  return out;
}

const git = (...args) => execFileSync("git", args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });

/** The modification time of an edited file; of a removed one, the time of the nearest folder above it that still exists. */
function mtimeOf(root, f) {
  let p = join(root, f.path);
  if (f.gone || !existsSync(p)) { do { p = dirname(p); } while (!existsSync(p) && p !== root); }
  return Math.floor(statSync(p).mtimeMs); // whole milliseconds, as an ISO time keeps them
}

/** Works out what the stamps would be now: the newest edited file of each area (with its path), or null when no file of the area is edited. */
export function newestEdits(root = process.cwd()) {
  const status = parseStatus(git("-C", root, "status", "--porcelain=v1", "-z", "--untracked-files=all"));
  const best = { codebase: null, userManual: null, apiDoc: null };
  for (const f of status) {
    for (const a of areasOf(f.path)) {
      const ms = mtimeOf(root, f);
      if (!best[a] || ms > best[a].ms) best[a] = { ms, path: f.path };
    }
  }
  return best;
}

const lastCommitMs = (root, paths) => { try { const t = git("-C", root, "log", "-1", "--format=%ct", "--", ...paths).trim(); return t ? Number(t) * 1000 : null; } catch { return null; } };
const apiBuiltMs = (root) => { try { const g = JSON.parse(readFileSync(join(root, "developer-docs/data/index.json"), "utf8")).meta?.generated; const ms = Date.parse(g); return Number.isFinite(ms) ? ms : null; } catch { return null; } };
const readStored = (root) => { try { return JSON.parse(readFileSync(join(root, STAMP_FILE), "utf8")); } catch { return null; } };

/** The stamps as they should be written: a stored stamp stays unless a file of its area has been edited after it; the API doc's is the time of its build. Returns the object, and what is stale. */
export function work(root = process.cwd()) {
  const stored = readStored(root);
  const edits = newestEdits(root);
  const keep = (name, firstCommitPaths) => {
    const old = stored?.[name];
    const e = edits[name];
    if (e && (!old || e.ms > Date.parse(old.modified))) return { modified: new Date(e.ms).toISOString(), text: textOf(e.ms), latest: e.path };
    if (old) return old;
    const c = lastCommitMs(root, firstCommitPaths);
    return c ? { modified: new Date(c).toISOString(), text: textOf(c), latest: "(last commit)" } : { modified: "", text: "unknown", latest: "" };
  };
  const built = apiBuiltMs(root);
  const apiDoc = built ? { modified: new Date(built).toISOString(), text: textOf(built), latest: "developer-docs/ (built by npm run docs:api)" } : (stored?.apiDoc ?? { modified: "", text: "not built yet", latest: "" });
  const stamps = {
    note: "When the code, the user manual and the developer reference (API doc) were last changed. Written by scripts/stamp.mjs (npm run stamp); read it with npm run stamp:show. Times are Indian time.",
    codebase: keep("codebase", [":(exclude)developer-docs", `:(exclude)${STAMP_FILE}`]),
    userManual: keep("userManual", ["src/components/HelpManualModal.tsx", "src/components/help", "src/lib/help"]),
    apiDoc,
  };
  const t = (s) => Date.parse(s.modified) || 0;
  const problems = [];
  if (edits.codebase && t(stored?.codebase ?? {}) < edits.codebase.ms) problems.push("codebase: files were edited after the stored stamp");
  if (edits.userManual && t(stored?.userManual ?? {}) < edits.userManual.ms) problems.push("userManual: guide files were edited after the stored stamp");
  if (t(stamps.codebase) > t(stamps.apiDoc)) problems.push(`apiDoc: the code is newer than the developer reference (${stamps.codebase.text} against ${stamps.apiDoc.text}): run npm run docs:api`);
  return { stamps, problems };
}

function main() {
  const show = process.argv.includes("--show");
  const { stamps, problems } = work();
  const line = (label, s) => `${label.padEnd(12)} ${s.text.padEnd(26)} ${s.latest}`;
  const lines = [line("codebase", stamps.codebase), line("user manual", stamps.userManual), line("api doc", stamps.apiDoc)];
  if (show) {
    console.log(lines.join("\n"));
    if (problems.length) { console.log("\nNot up to date:\n- " + problems.join("\n- ") + "\n(npm run stamp writes the stamps; the API doc stamp moves only with npm run docs:api)"); process.exit(1); }
    console.log("\nUp to date.");
    return;
  }
  writeFileSync(join(process.cwd(), STAMP_FILE), JSON.stringify(stamps, null, 2) + "\n");
  console.log(`${STAMP_FILE} written:\n${lines.join("\n")}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
