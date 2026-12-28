// src/components/AdminTabs.tsx
//
// THE ROW OF UNDERLINE TABS of the admin managers (Holiday Manager, PAX directory editor, IMS access manager): one place for the look and the slide, only the colour differs. The chosen tab is marked by a coloured underline with a soft glow above it, and that mark slides to the tab that is pressed
// (the stretch-and-bounce of dsp-shared/SlideTrack; the underline is the pill of the row). The line under the whole row is the row's own inset shadow, so the chosen underline lies over it exactly where the old tabs' border did.
"use client";

import React from "react";
import SlideTrack from "dsp-shared/SlideTrack";

export type AdminTabTone = "amber" | "teal";
export interface AdminTab<T extends string> { id: T; label: string; icon: React.ReactNode; show: boolean }

/** Whole class names (Tailwind reads them as written): the mark under the chosen tab, and the colour of its words. */
const TONES: Record<AdminTabTone, { pill: string; text: string }> = {
  amber: { pill: "border-amber-500 bg-gradient-to-t from-amber-50/90 to-transparent", text: "text-amber-800" },
  teal: { pill: "border-teal-500 bg-gradient-to-t from-teal-50/90 to-transparent", text: "text-teal-700" },
};

export function AdminTabs<T extends string>({ label, tabs, tab, onTab, tone }: { label: string; tabs: Array<AdminTab<T>>; tab: T; onTab: (id: T) => void; tone: AdminTabTone }) {
  const t = TONES[tone];
  return (
    <SlideTrack role="tablist" aria-label={label} className="flex flex-wrap gap-x-1 shadow-[inset_0_-0.0625rem_0_0_rgb(226_232_240/0.8)]" pillClassName={`border-b-[0.1875rem] bg-transparent ${t.pill}`}>
      {tabs.filter((x) => x.show).map((x) => (
        <button key={x.id} type="button" data-slide-item role="tab" aria-selected={tab === x.id} onClick={() => onTab(x.id)}
          className={`inline-flex items-center gap-2 rounded-t-xl px-4 py-3 text-sm font-semibold ${tab === x.id ? t.text : "text-slate-500 hover:text-slate-800 hover:shadow-[inset_0_-0.1875rem_0_0_rgb(203_213_225)]"}`}>
          {x.icon}{x.label}
        </button>
      ))}
    </SlideTrack>
  );
}
