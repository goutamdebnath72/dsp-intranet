// Run (from the project root): npx tsx --tsconfig tsconfig.selftest.json src/components/tools/LoadingMessage.selftest.tsx
// Checks "Loading . . .", the one message a utility shows while it waits: the word and three dots in the middle of the empty space, the dots hopping up and down one after another, announced to a screen reader as a busy status,
// sized in rem (so it follows the text size), still for a reader who asked for less motion, and used by the live-card gate and by every kind of wait (the gate, a card that is fetched when drawn, a fare box).
import { readdirSync, readFileSync, statSync } from "node:fs";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { LiveGate } from "./live/LivePieces";
import { LoadingMessage } from "./LoadingMessage";

let pass = 0, fail = 0;
const ok = (name: string, c: boolean, d = "") => { if (c) pass++; else { fail++; console.log("FAIL", name, d); } };
const text = (h: string) => h.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();

const panel = renderToStaticMarkup(<LoadingMessage label="Fetching the weather" />);
ok("it says Loading with three dots, and nothing else on the screen", text(panel) === "Loading . . ." && (panel.match(/class="dot-hop"/g) ?? []).length === 3, text(panel));
ok("the dots start one after another (three different delays), so they hop in turn", new Set(panel.match(/animation-delay:[0-9.]+s/g)).size === 3, panel);
ok("it is in the middle of its space, across and down, and the empty space is tall enough to be a screen of its own (in rem, not pixels)", /\bflex\b/.test(panel) && /\bitems-center\b/.test(panel) && /\bjustify-center\b/.test(panel) && /\bw-full\b/.test(panel) && /min-h-\[10rem\]/.test(panel) && !/\d+px/.test(panel), panel);
ok("a screen reader hears a polite busy status with the label it was given, not the dots", /role="status"/.test(panel) && /aria-live="polite"/.test(panel) && /aria-busy="true"/.test(panel) && /aria-label="Fetching the weather"/.test(panel) && /aria-hidden="true"/.test(panel));
const small = renderToStaticMarkup(<LoadingMessage compact label="Loading the stations" className="justify-start" />);
ok("the compact message (a small box inside a card) has no tall empty space, takes the caller's class, and still says Loading with three hopping dots", text(small) === "Loading . . ." && !/min-h-\[10rem\]/.test(small) && /\bjustify-start\b/.test(small) && /data-loading-message="compact"/.test(small) && (small.match(/dot-hop/g) ?? []).length === 3);
ok("with no label it still announces itself as Loading", /aria-label="Loading"/.test(renderToStaticMarkup(<LoadingMessage />)));

// the animation: up and down, one after another, kept still on request
const css = readFileSync("src/app/globals.css", "utf8");
ok("the dots move UP AND DOWN (a translate on the vertical axis that goes up and comes back), not only fade", /@keyframes dotHop[\s\S]*?translateY\(0\)[\s\S]*?translateY\(-0\.35em\)/.test(css) && /\.dot-hop \{[^}]*animation: dotHop [0-9.]+s ease-in-out infinite/s.test(css));
ok("a reader who asked for less motion sees still dots", /prefers-reduced-motion: reduce\) \{\s*\.dot-hop \{ animation: none/.test(css));

// who uses it
const gate = (state: "loading" | "ok" | "error") => renderToStaticMarkup(<LiveGate state={state} error="" reload={() => {}} what="the news"><p>CARD</p></LiveGate>);
ok("the live-card gate shows this message, labelled for the card, while it waits (no grey pulsing boxes), the card when it is there, and the error when it failed", /data-loading-message="panel"/.test(gate("loading")) && /aria-label="Fetching the news"/.test(gate("loading")) && !/animate-pulse/.test(gate("loading")) && /CARD/.test(gate("ok")) && !/data-loading-message/.test(gate("ok")) && /cannot be shown just now/.test(gate("error")));
const noOld = ["src/tools", "src/components/tools"].flatMap((d) => {
  const out: string[] = [];
  const walk = (p: string) => { for (const n of readdirSync(p)) { const f = `${p}/${n}`; if (statSync(f).isDirectory()) walk(f); else if (/\.tsx$/.test(n) && !/selftest/.test(n)) out.push(f); } };
  walk(d); return out;
}).filter((f) => /animate-pulse|Loader2/.test(readFileSync(f, "utf8")) && !/LoadingMessage/.test(f));
ok("no utility draws a pulsing grey box or a spinner for a wait any more (the only 'animate-pulse' left would be for something else)", noOld.length === 0, noOld.join());

console.log(`LoadingMessage selftest: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
