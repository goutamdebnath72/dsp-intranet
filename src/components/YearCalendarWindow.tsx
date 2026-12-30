// src/components/YearCalendarWindow.tsx
// The window of the full-year calendar in the design of the month calendar (my request, 2026-12-30). The card is dsp-shared YearCalendar; this file only gives it a window: the one dark layer (dsp-scrim), the page that does not scroll behind it, the shared cross, Escape, and the same quiet fade-and-grow the old window had.
// It replaced the plain full-year calendar made with a library (deleted 2026-12-30, my request, after I saw this one).
"use client";

import React, { useEffect } from "react";
import { AnimatePresence, motion } from "framer-motion";
import YearCalendar, { YEAR_CARD_MAX_REM } from "dsp-shared/YearCalendar";
import type { CalendarEvents } from "dsp-shared/DateCalendar";
import { ModalCross, MODAL_X_FRAME_STYLE } from "dsp-shared/ModalCloseX";
import { usePageScrollLock } from "dsp-shared/usePageScrollLock";
import { HOLIDAY_WORD } from "@/lib/holidays/calendarEvents";

interface YearCalendarWindowProps {
  isOpen: boolean;
  onClose: () => void;
  year: number;
  /** the holidays of every year the card has loaded, by day (the card keeps this year's) */
  events: CalendarEvents;
}

/** the order of the kinds in the key of the card: closed, festival, restricted (the words the events carry) */
const KIND_ORDER = Object.values(HOLIDAY_WORD);

export function YearCalendarWindow({ isOpen, onClose, year, events }: YearCalendarWindowProps) {
  usePageScrollLock(isOpen);
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, onClose]);

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2, ease: "easeInOut" }} className="dsp-scrim fixed inset-0 backdrop-blur-xs z-[80]" onClick={onClose} aria-hidden="true" />
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            transition={{ duration: 0.2, ease: "easeInOut" }}
            className="fixed inset-0 z-[90] p-4 overflow-y-auto"
            role="dialog"
            aria-modal="true"
            aria-label={`Calendar of ${year}`}
            onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
          >
            <div className="relative mx-auto my-8 w-full max-w-[min(var(--yw),100%)] lg:max-w-[min(var(--yw),calc(100vw-14.5rem))]" style={{ ...MODAL_X_FRAME_STYLE, ["--yw" as string]: `${YEAR_CARD_MAX_REM}rem` }}>
              <YearCalendar year={year} events={events} order={KIND_ORDER} />
              <ModalCross label="Close" place="outside-inside" onClick={onClose} />
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
