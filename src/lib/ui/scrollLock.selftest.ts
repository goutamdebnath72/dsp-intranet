// Run it from the project root: npx tsx --tsconfig tsconfig.selftest.json src/lib/ui/scrollLock.selftest.ts
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

let pass = 0, fail = 0;
const ok = (name: string, c: boolean, d = "") => { if (c) pass++; else { fail++; console.log("FAIL", name, d); } };

// The lock itself (one window, two windows in either order, scrollbar padding, fifty rounds) is tested once in dsp-shared (src/scrim.selftest.ts). Here I check only that this app uses it.
// I check that nobody else writes <html>'s overflow or padding any more.
const walk = (d: string): string[] => readdirSync(d).flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? walk(p) : /\.(tsx?|jsx?)$/.test(n) && !/selftest/.test(n) ? [p] : []; });
const offenders = walk("src").filter((f) => /(?:style\.overflow|style\.paddingRight)\s*=/.test(readFileSync(f, "utf8").replace(/\/\/.*$/gm, "")));
ok("only the shared lock writes the page's overflow and padding (every window uses it)", offenders.length === 0, offenders.join(", "));
const users = ["OmnibarModal", "AnnouncementModal", "HelpManualModal", "CircularsModal", "HomePageClient"].every((n) => /lockPageScroll\(\)/.test(readFileSync(`src/components/${n}.tsx`, "utf8")));
ok("the search window, the guide, the circulars list, the announcement and the home page all use the shared lock", users);
const small = ["LoginModal", "LogoModal", "LogoViewerModal", "AppDrawer", "AppGateModal", "ConfirmModal", "ChangePasswordModal", "YearCalendarWindow", "ViewerShell"].every((n) => /usePageScrollLock\(/.test(readFileSync(`src/components/${n}.tsx`, "utf8")));
ok("every other window of the app locks the page too (usePageScrollLock)", small);

// I check that the search window leaves nothing of its own behind when it closes.
const om = readFileSync("src/components/OmnibarModal.tsx", "utf8");
ok("closing the search window clears a viewer or announcement left open over it", /if \(isOpen\) return;\s*setSelectedCircularId\(null\);\s*setSelectedAnnouncement\(null\);/.test(om));

console.log(`scrollLock selftest: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
