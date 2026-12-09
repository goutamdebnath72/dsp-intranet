// src/lib/holidays/bareDate.ts
//
// A line that is only a calendar date ("1st may", "15 august 2026", "may 1"): the person wants to know about that day, which for this intranet means "is it a holiday?". PURE (no database), so the browser's planner
// (src/records/plan.ts) and the server's holiday answer path (src/lib/nl2sql/omnibar.ts, src/records/domains.ts) read the SAME rule. The month names are here too; terms.ts takes them from here.

export const MONTH_NAMES: Record<string, number> = {
  jan: 1, january: 1,
  feb: 2, february: 2,
  mar: 3, march: 3,
  apr: 4, april: 4,
  may: 5,
  jun: 6, june: 6,
  jul: 7, july: 7,
  aug: 8, august: 8,
  sep: 9, sept: 9, september: 9,
  oct: 10, october: 10,
  nov: 11, november: 11,
  dec: 12, december: 12,
};

const MONTH_WORD = Object.keys(MONTH_NAMES).sort((a, b) => b.length - a.length).join("|");
const DAY = "(?:[0-2]?\\d|3[01])(?:st|nd|rd|th)?";
const YEAR = "(?:\\s*,?\\s*20\\d{2})?";
const DAY_FIRST = new RegExp(`^(?:the\\s+)?${DAY}\\s+(?:of\\s+)?(?:${MONTH_WORD})\\.?${YEAR}$`, "i");
const MONTH_FIRST = new RegExp(`^(?:${MONTH_WORD})\\.?\\s+${DAY}${YEAR}$`, "i");

/** True when the whole line is one calendar date written with a month NAME (not "1/5", which could be anything). */
export function isBareDate(line: string): boolean {
  const t = String(line ?? "").trim();
  return t.length >= 3 && t.length <= 24 && (DAY_FIRST.test(t) || MONTH_FIRST.test(t));
}

/** The line the holiday engine understands for a bare date ("1st may" -> "is 1st may a holiday"); any other line is returned as it is. */
export const holidayLine = (line: string): string => (isBareDate(line) ? `is ${line.trim()} a holiday` : line);
