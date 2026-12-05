// src/components/tools/LoadingMessage.tsx
//
// THE ONE WAY A UTILITY SAYS IT IS WAITING: "Loading . . ." in the middle of the empty space, the three dots hopping up and down one after another. Every card, tab, document and fare box that asks for something draws this and
// nothing else while it waits (the pulsing grey boxes and the small spinners are gone). scripts/scan-waits.mjs reads the code, lists every place a utility waits, and its test fails for one that does not draw this message.
// `label` is what a screen reader hears ("Fetching the weather"); the words on the screen are always "Loading". `compact` is for a small box inside a card (a fare box, a result tile): no tall empty space, left to the caller's
// width. LoadingOverlay is the same message over the whole screen, for a window whose code is still coming. The size follows the reader's text size (rem), the dots keep still for a reader who asked for less motion (the .dot-hop rule in src/app/globals.css).
"use client";

import React, { useState } from "react";

export function LoadingMessage({ label = "Loading", compact = false, className = "" }: { label?: string; compact?: boolean; className?: string }) {
  return (
    <div role="status" aria-live="polite" aria-busy="true" aria-label={label} data-loading-message={compact ? "compact" : "panel"} className={`flex w-full items-center ${/\bjustify-/.test(className) ? "" : "justify-center"} text-center font-semibold text-slate-500 ${compact ? "py-2 text-sm" : "min-h-[10rem] py-8 text-base"} ${className}`}>
      <span aria-hidden="true">
        Loading
        <span className="ml-1.5 inline-flex gap-1.5">
          {[0, 1, 2].map((i) => <span key={i} className="dot-hop" style={{ animationDelay: `${(i * 0.18).toFixed(2)}s` }}>.</span>)}
        </span>
      </span>
    </div>
  );
}

/** The same message over the whole screen, for a WINDOW that has been asked for (the search window, the guide) and whose code has not arrived yet: a dim backdrop and the message in a small white card in the middle. */
export function LoadingOverlay({ label = "Loading" }: { label?: string }) {
  return (
    <div data-loading-overlay className="fixed inset-0 z-[130] flex items-center justify-center bg-neutral-900/40 p-4 backdrop-blur-[2px]">
      <div className="rounded-2xl bg-white px-8 py-4 shadow-2xl">
        <LoadingMessage compact label={label} className="text-base" />
      </div>
    </div>
  );
}

/** An <iframe> (a PDF) that says "Loading . . ." in the middle of its box until the page inside has loaded, instead of standing blank and white. The box around it must be positioned (relative). */
export function LoadingFrame({ label = "Loading", className = "", ...frame }: React.IframeHTMLAttributes<HTMLIFrameElement> & { label?: string }) {
  const [loaded, setLoaded] = useState(false);
  return (
    <>
      {!loaded && <div data-frame-loading className="absolute inset-0 flex items-center justify-center"><LoadingMessage label={label} /></div>}
      {/* eslint-disable-next-line jsx-a11y/iframe-has-title */}
      <iframe {...frame} onLoad={() => setLoaded(true)} className={`${className} ${loaded ? "" : "opacity-0"}`} />
    </>
  );
}
