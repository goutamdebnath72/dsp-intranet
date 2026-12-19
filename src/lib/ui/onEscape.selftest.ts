// Run (from the project root): npx tsx --tsconfig tsconfig.selftest.json src/lib/ui/onEscape.selftest.ts
// A picture opens over the page in the shared viewer (dsp-shared PictureLightbox) and Escape closes the picture only, never the search window behind it; a full-screen layer of mine (the viewers) takes Escape through onEscape.
import { readFileSync } from "node:fs";
import { onEscape } from "./onEscape";

let pass = 0, fail = 0;
const ok = (name: string, c: boolean, d = "") => { if (c) pass++; else { fail++; console.log("FAIL", name, d); } };

// I take Escape for the layer and stop it, so the handler of the search window (which closes it on Escape) never sees it
const target = new EventTarget();
let closed = 0, windowSaw = 0;
// (Node's EventTarget has no capture and bubble phases, only the order of the listeners; in a browser the capture handler on window runs before any bubble handler whatever the order, so I put mine first here)
const letGo = onEscape(target, () => { closed++; });
target.addEventListener("keydown", () => { windowSaw++; }); // the search window's own handler
const key = (k: string) => Object.assign(new Event("keydown", { cancelable: true }), { key: k });
target.dispatchEvent(key("a"));
ok("another key does nothing to the layer and reaches the page as usual", closed === 0 && windowSaw === 1);
const esc = key("Escape");
target.dispatchEvent(esc);
ok("Escape closes the layer and is NOT seen by the search window's handler (it stays open; the next Escape closes it)", closed === 1 && windowSaw === 1 && esc.defaultPrevented);
letGo();
target.dispatchEvent(key("Escape"));
ok("once the layer is closed, Escape goes back to the page (the handler is let go)", closed === 1 && windowSaw === 2);

// The search window closes on Escape in TopBar (a capture handler on window) unless the key comes from inside an element that owns Escape: the shared viewer's layer is marked data-escape-own
const topbar = readFileSync("src/components/TopBar.tsx", "utf8");
const modal = readFileSync("node_modules/dsp-shared/src/PictureModal.tsx", "utf8");
ok("TopBar leaves an Escape that comes from inside an element marked data-escape-own alone, and the shared viewer's layer is marked so and keeps the key to itself", /closest\('\[data-select-open="true"\], \[data-escape-own="true"\]'\)/.test(topbar) && /data-escape-own="true"/.test(modal) && /nativeEvent\.stopPropagation\(\)/.test(modal));

// every picture of the story card and every head's portrait opens in the one shared viewer; the app has no viewer of its own for one picture
const card = readFileSync("src/tools/dsphistory/DspHistoryCard.tsx", "utf8");
const heads = readFileSync("src/tools/dsphistory/HeadsTab.tsx", "utf8");
ok("the story card and the heads' portraits open their picture in dsp-shared's PictureLightbox (no target=_blank link to a picture file, no viewer of the app's own)", /from "dsp-shared\/PictureLightbox"/.test(card) && /<PictureLightbox /.test(card) && /from "dsp-shared\/PictureLightbox"/.test(heads) && /<PictureLightbox /.test(heads) && !/<a href=\{photoSrc/.test(card) && !/ImageLightbox/.test(card + heads));

ok("both carry their picture on the opener (lightboxOpener), so that the shared viewer shows the arrows for the whole set with no code of the page", /\{\.\.\.lightboxOpener\(pic\)\}/.test(card) && /\{\.\.\.lightboxOpener\(pic\)\}/.test(heads));
console.log(`onEscape: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
