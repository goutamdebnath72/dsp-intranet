// src/lib/holidays/calendarEvents.ts
//
// What the People & Events calendar (components/PeopleCalendar.tsx) needs from the holiday rows, as plain functions so they can be tested alone (my request, 2026-12-29: the shared calendar of dsp-shared replaces the old one on the Calendar tab).
// A holiday row has a type: CH closed, FH festival, RH restricted. Each type keeps the colour it always had here (red, blue, purple); the card draws one dot per event under a day in the colour given and the line of the picked day in the same colour.
// Days are text "yyyy-MM-dd" in India's zone, made with Luxon (the program never uses the built-in Date; src/lib/dates.selftest.ts guards that).

import { DateTime } from "luxon";
import type { CalendarEvents } from "dsp-shared/DateCalendar";

export type HolidayRow = { id: number; date: string; title?: string; name?: string; type: string };
/** A holiday after reading: the day as Luxon and as the JS Date the full-year calendar's library asks for (made at its edge only). */
export type ReadHoliday = { id: number; title: string; type: string; date: DateTime; dateObj: Date };

export const HOLIDAY_TONE: Record<string, string> = { CH: "#ef4444", FH: "#3b82f6", RH: "#9333ea" };
/** The word on the line of the day, in the place where an appointment's time stands. */
export const HOLIDAY_WORD: Record<string, string> = { CH: "Closed", FH: "Festival", RH: "Restricted" };
/** The colour class of the day number in the list under the card (these were the colours of the list before). */
export const HOLIDAY_TEXT: Record<string, string> = { CH: "text-red-600", FH: "text-blue-600", RH: "text-purple-600" };

/** The rows as the API sends them (the date is a full timestamp; Luxon moves it back into the local day, so 31 December 18:30 UTC is 1 January) -> readable holidays. */
export function readHolidays(rows: HolidayRow[]): ReadHoliday[] {
  return rows.map((h) => {
    const date = DateTime.fromISO(h.date).startOf("day");
    return { id: h.id, title: h.name ?? h.title ?? "", type: h.type, date, dateObj: date.toJSDate() };
  });
}

export const ymdOf = (d: DateTime): string => d.toFormat("yyyy-MM-dd");

/** Holidays -> the events the shared calendar takes: { "2026-12-25": [{ time: "Festival", title: "Christmas Day", tone }, ...] }, in the order of the rows. */
export function holidayEvents(list: ReadHoliday[]): CalendarEvents {
  const out: CalendarEvents = {};
  for (const h of list) (out[ymdOf(h.date)] ??= []).push({ time: HOLIDAY_WORD[h.type] ?? h.type, title: h.title, tone: HOLIDAY_TONE[h.type] });
  return out;
}

/** The holidays of the month of `day` ("yyyy-MM-dd"), by day. */
export function monthHolidays(list: ReadHoliday[], day: string): ReadHoliday[] {
  const month = day.slice(0, 7);
  return list.filter((h) => ymdOf(h.date).slice(0, 7) === month).sort((a, b) => a.date.day - b.date.day);
}

/** Add rows of another year to what is already held, never the same row twice. */
export function addRows(held: HolidayRow[], more: HolidayRow[]): HolidayRow[] {
  const seen = new Set(held.map((h) => h.id));
  return [...held, ...more.filter((h) => !seen.has(h.id))];
}

/** The words the "+" asks the search window, for a year: the Holiday Manager's own words (src/lib/holidays/admin/intent.ts reads "manage" + "holidays" + the year). The calendar asks this text AHEAD of the press and again at the press, so it is written once, here. */
export const holidayManagerQuestion = (year: number | string): string => `manage holidays ${year}`;
