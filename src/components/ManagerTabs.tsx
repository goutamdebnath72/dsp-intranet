// src/components/ManagerTabs.tsx
//
// THE ROW OF BLUE PILL TABS of the Announcement, Circular and Access-log managers (my request, 2026-12-28: every horizontal selection slides): one place for the look and the slide. The chosen tab is a blue pill that slides, stretches and bounces to the tab that is pressed
// (dsp-shared/SlideTrack). The three managers pass their own label and keep their own names (AnnouncementTabs, CircularTabs, AccessLogTabs), which only call this.
"use client";

import React from "react";
import SlideTrack from "dsp-shared/SlideTrack";

export interface ManagerTab<T extends string> { id: T; label: string; icon: React.ReactNode; show?: boolean }

export function ManagerTabs<T extends string>({ label, tabs, tab, onTab }: { label: string; tabs: Array<ManagerTab<T>>; tab: T; onTab: (id: T) => void }) {
  return (
    <SlideTrack as="nav" className="flex flex-wrap gap-1 border-b border-slate-200/80 pb-2" pillClassName="rounded-xl bg-blue-600 shadow-md shadow-blue-500/20" aria-label={label}>
      {tabs.filter((t) => t.show !== false).map((t) => {
        const active = t.id === tab;
        return (
          <button key={t.id} type="button" data-slide-item aria-pressed={active} onClick={() => onTab(t.id)}
            className={`flex cursor-pointer items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold ${active ? "text-white" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"}`}>
            {t.icon}
            {t.label}
          </button>
        );
      })}
    </SlideTrack>
  );
}
