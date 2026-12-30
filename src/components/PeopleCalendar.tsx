// src/components/PeopleCalendar.tsx
"use client";

// The Calendar tab of People & Events (my request, 2026-12-29): the shared calendar card of dsp-shared (the one of all three apps) shows the holidays, instead of the old calendar made with a library (EventCalendar.tsx, removed).
//  - Each holiday is an event: a dot under its day in its colour (closed red, festival blue, restricted purple), and the line under the card tells what is on the picked day (the word of its type, then the name).
//  - Under the card the list "Events in <month>" stays (it shows ALL of a day's holidays, the line shows the first), and follows the month the card shows.
//  - The small year button on the card (top right, over the month and year) opens the full-year calendar (YearCalendarWindow, built on dsp-shared YearCalendar, in the design of this card) for the year shown.
//  - The "+" belongs to the people who may manage holidays (the HOD of C&IT and the delegates he authorised; /api/holidays/can-manage says it). It opens the search window and asks "manage holidays <year>" at once, so the person lands on the Holiday Manager's
//    "Confirm it is you" page (choose the e-mail, receive and type the one-time code) and then in the Manager with its jobs as menu options (put a year in, clear it, delegates, history). Nothing is typed and no Enter is needed. The Manager checks the authority and
//    the code again; the calendar only shows the way. For everybody else the "+" stays dimmed.
//    To make it quick for them, the calendar prepares quietly ahead of the press (see THE HEAD START below): the Manager's page code, the search answer and the door's status.
//  - Holidays of another year are asked for when the card first shows a month of it, as the old calendar did, and kept for the session.

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { DateTime } from "luxon";
import DateCalendar from "dsp-shared/DateCalendar";
import { YearCalendarWindow } from "./YearCalendarWindow";
import type { FetchedHoliday } from "./PeopleAndEvents";
import { addRows, HOLIDAY_TEXT, holidayEvents, holidayManagerQuestion, monthHolidays, readHolidays, ymdOf, type HolidayRow } from "@/lib/holidays/calendarEvents";
import { askInSearchWindow } from "@/lib/help/openSearch";
import { prefetchAnswer } from "@/hooks/useOmniSearch";
import { warmStepUpGate } from "./StepUpGate";
import { preloadManagementPanels } from "./managementPanels";
import { useVerifiedSession } from "./SessionGuard";

interface PeopleCalendarProps {
  holidays: FetchedHoliday[];
  isLoading: boolean;
}

const toRows = (h: FetchedHoliday[]): HolidayRow[] => h as unknown as HolidayRow[];

export function PeopleCalendar({ holidays: first }: PeopleCalendarProps) {
  const [rows, setRows] = useState<HolidayRow[]>(() => toRows(first));
  const [fetchedYears, setFetchedYears] = useState<number[]>([DateTime.local().year]);
  const [shown, setShown] = useState<string>(() => ymdOf(DateTime.local()));
  const [yearOpen, setYearOpen] = useState<number | null>(null);
  // who may manage holidays: null = not (or not known yet); else the ticket the search window's address carries
  const [manager, setManager] = useState<string | null>(null);

  // Who may use the Holiday Manager is asked when a person is signed in, and asked again when the sign-in changes (my request, 2026-12-29: the card is already on screen when a person signs in, so asking only once when it appeared left the "+" off until a reload, and left it on after a sign-out).
  // A guest costs no request at all.
  const { data: session, status } = useVerifiedSession();
  const signedInAs = status === "authenticated" ? String((session?.user as { ticketNo?: string } | undefined)?.ticketNo ?? "") || "in" : null;
  useEffect(() => {
    if (signedInAs === null) { setManager(null); return; }
    let live = true;
    fetch("/api/holidays/can-manage", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { can?: boolean; ticket?: string } | null) => { if (live) setManager(d?.can ? String(d.ticket ?? "") : null); })
      .catch(() => undefined);
    return () => { live = false; };
  }, [signedInAs]);

  const year = Number(shown.slice(0, 4));

  // THE HEAD START (my request, 2026-12-29: the Holiday Manager's "Confirm it is you" page came late). Only for a person who may manage holidays, and quietly: (1) the Manager's page code is fetched now (it is otherwise fetched when the one-time code is accepted),
  // (2) the search answer for "manage holidays <year>" is asked now, so the "+" finds it ready and the window does not wait for the search to think, (3) the door's status is asked, so its two e-mail choices are there the moment the window opens.
  // Nothing is shown, nothing is sent to anybody: the one-time code is sent only when the person presses "Send me a code". Everybody else costs nothing: no request is made for them.
  useEffect(() => {
    if (manager === null) return;
    preloadManagementPanels();
    prefetchAnswer(holidayManagerQuestion(year), manager || undefined);
    warmStepUpGate("admin");
  }, [manager, year]);

  // the holidays of a year the card has moved to, once
  useEffect(() => {
    if (fetchedYears.includes(year)) return;
    let live = true;
    (async () => {
      try {
        const response = await fetch(`/api/holidays/get-by-year?year=${year}`);
        if (!response.ok || !live) return;
        const data = await response.json();
        const more: HolidayRow[] = Array.isArray(data) ? data : data.holidays || data.data || [];
        setRows((prev) => addRows(prev, more));
        setFetchedYears((prev) => [...prev, year]);
      } catch (error) {
        console.error(`Failed to fetch holidays for ${year}:`, error);
      }
    })();
    return () => { live = false; };
  }, [year, fetchedYears]);

  const list = useMemo(() => readHolidays(rows), [rows]);
  const events = useMemo(() => holidayEvents(list), [list]);
  const ofMonth = useMemo(() => monthHolidays(list, shown), [list, shown]);
  const onNavigate = useCallback((day: string) => setShown(day), []);

  return (
    <>
      {/* The card takes the width of this box (one unit = 1/503 of it), up to its natural 25rem */}
      <div className="mx-auto w-full max-w-[25rem]" onPointerEnter={manager !== null ? () => warmStepUpGate("admin") : undefined} style={{ containerType: "inline-size", ["--dc-unit" as string]: "calc(100cqw / 503)" }}>
        <DateCalendar
          label="Holiday calendar"
          value={ymdOf(DateTime.local())}
          onPick={() => undefined}
          events={events}
          onNavigate={onNavigate}
          followChip
          onYear={(y) => setYearOpen(y)}
          onAdd={manager !== null ? (day) => { warmStepUpGate("admin"); askInSearchWindow(holidayManagerQuestion(day.slice(0, 4))); } : undefined}
        />
      </div>

      <div className="mt-4 flex-1 min-h-0">
        <h3 className="text-sm font-semibold text-neutral-600 mb-2 px-1">Events in {DateTime.fromISO(shown).toFormat("LLLL yyyy")}</h3>
        <div className="h-32 overflow-y-auto scrollbar-thin scrollbar-thumb-neutral-300 hover:scrollbar-thumb-neutral-400 pr-2 space-y-1.5 pb-1">
          {ofMonth.length > 0 ? (
            ofMonth.map((holiday) => (
              <div key={holiday.id} className="flex items-center gap-2 text-xs p-1.5 bg-white rounded-sm border shadow-xs">
                <span className={`font-semibold w-8 text-center shrink-0 ${HOLIDAY_TEXT[holiday.type] || "text-neutral-500"}`}>{holiday.date.toFormat("dd")}</span>
                <span className="text-neutral-700 truncate">{holiday.title}</span>
              </div>
            ))
          ) : (
            <p className="text-xs text-neutral-400 text-center pt-4">No specific events listed for this month.</p>
          )}
        </div>
      </div>

      <YearCalendarWindow isOpen={yearOpen !== null} onClose={() => setYearOpen(null)} year={yearOpen ?? year} events={events} />
    </>
  );
}
