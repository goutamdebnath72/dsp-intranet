// src/components/tools/Pills.tsx
//
// A row of tabs shared by the cards of the search bar (the AICPI card's tabs, the Durgapur areas card's tabs): a real tab list (the arrow keys, Home and End move between the tabs), and the chosen tab has a pill that slides to it (the stretch-and-bounce of dsp-shared/SlideTrack).
// I write `gradient`, the pill's colour, as whole Tailwind classes so that the stylesheet has them.
"use client";

import React from "react";
import SlideTrack from "dsp-shared/SlideTrack"; // the one slow-motion sliding pill of all the apps

export function Pills<T extends string>({ tabs, value, onChange, label, gradient = "from-amber-500 to-orange-500 shadow-amber-500/30", link }: { tabs: Array<{ id: T; text: string; swatch?: string }>; value: T; onChange: (v: T) => void; label: string; gradient?: string; /** The ids that tie a tab to its panel (aria-controls), when the page has real panels. */ link?: (id: T) => { tab: string; panel: string } }) {
  const move = (e: React.KeyboardEvent, i: number) => {
    const to = e.key === "ArrowRight" ? (i + 1) % tabs.length : e.key === "ArrowLeft" ? (i - 1 + tabs.length) % tabs.length : e.key === "Home" ? 0 : e.key === "End" ? tabs.length - 1 : -1;
    if (to < 0) return;
    e.preventDefault();
    onChange(tabs[to].id);
    e.currentTarget.closest("[role=tablist]")?.querySelectorAll<HTMLElement>("[role=tab]")[to]?.focus();
  };
  return (
    <SlideTrack role="tablist" aria-label={label} className="inline-flex max-w-full flex-wrap gap-0.5 rounded-2xl border border-slate-200 bg-white/80 p-1 shadow-xs" pillClassName={`rounded-xl bg-gradient-to-r shadow-md ${gradient}`}>
      {tabs.map((t, i) => (
        <button key={t.id} type="button" data-slide-item role="tab" {...(link ? { id: link(t.id).tab, "aria-controls": link(t.id).panel } : {})} aria-selected={value === t.id} tabIndex={value === t.id ? 0 : -1} onKeyDown={(e) => move(e, i)} onClick={() => onChange(t.id)}
          className={`rounded-xl px-3.5 py-1.5 text-sm font-bold ${value === t.id ? "text-white" : "text-slate-600 hover:text-slate-900"}`}>
          <span className="relative inline-flex items-center gap-1.5">{t.swatch && <span aria-hidden="true" data-swatch={t.swatch} className="h-3 w-3 rounded-[0.1875rem] ring-1 ring-white/70" style={{ background: t.swatch }} />}{t.text}</span>
        </button>
      ))}
    </SlideTrack>
  );
}

