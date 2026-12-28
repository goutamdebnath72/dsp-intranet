// src/components/tools/live/PillTabs.tsx
//
// THE ROW OF ROUND TABS of a live card (the news card: Business, Steel, English ...; the sports card: India, International). One look for both, so the cards are alike: a pill, the open one filled with the card's colour, the others outlined.
// `tone` is the colour (sky for the news, emerald for sports); `counts` adds the number of stories of each tab in a small chip. The tabs are real tabs for a screen reader (role tab, aria-selected).
"use client";

import React from "react";
import SlideTrack from "dsp-shared/SlideTrack"; // the one slow-motion sliding pill of all the apps

export type PillTone = "sky" | "emerald";

/** The pill that slides to the open tab (the text of the open tab is white). */
const PILL: Record<PillTone, string> = {
  sky: "bg-gradient-to-r from-sky-600 to-indigo-600 shadow-md shadow-sky-500/30",
  emerald: "bg-gradient-to-r from-emerald-600 to-teal-600 shadow-md shadow-emerald-500/30",
};
const ON = "border border-transparent text-white";
const OFF: Record<PillTone, string> = {
  sky: "border border-slate-200 bg-white text-slate-600 hover:border-sky-300 hover:text-sky-700",
  emerald: "border border-slate-200 bg-white text-slate-600 hover:border-emerald-300 hover:text-emerald-700",
};

export function PillTabs<T extends string>({ label, tabs, value, onChange, tone, counts }: {
  /** What the tabs are, for a screen reader ("Kind and language of the news"). */
  label: string;
  tabs: ReadonlyArray<readonly [T, string]>;
  value: T;
  onChange: (tab: T) => void;
  tone: PillTone;
  /** The number to show in each tab's chip, or null for none. */
  counts?: (tab: T) => number | null;
}) {
  return (
    <SlideTrack role="tablist" aria-label={label} className="mb-3 flex flex-wrap gap-2" pillClassName={`rounded-full ${PILL[tone]}`}>
      {tabs.map(([tab, text]) => {
        const n = counts?.(tab) ?? null;
        return (
          <button key={tab} type="button" data-slide-item role="tab" aria-selected={value === tab} onClick={() => onChange(tab)} className={`rounded-full px-4 py-1.5 text-sm font-bold ${value === tab ? ON : OFF[tone]}`}>
            {text}{n !== null ? <span className={`ml-1.5 rounded-full px-1.5 text-xs ${value === tab ? "bg-white/25" : "bg-slate-100"}`}>{n}</span> : null}
          </button>
        );
      })}
    </SlideTrack>
  );
}
