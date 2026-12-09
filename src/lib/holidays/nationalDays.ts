// src/lib/holidays/nationalDays.ts
//
// The four NATIONAL holidays of India, which fall on the same date every year: Republic Day (26 January), International Labour Day (1 May), Independence Day (15 August) and the birthday of Mahatma Gandhi (2 October).
// A holiday answer says so, with what the day is. They are looked up by DATE and only for a Closed Holiday (CH): another holiday that happens to fall on the same date (Durga Puja on 2 October, say) is not a national one
// and gets no such line. PURE (no database), so format.ts, which builds the answer's details, stays trivially testable.

const NATIONAL: Record<string, string> = {
  "1-26": "On this day in 1950 the Constitution of independent India was first implemented (Republic Day).",
  "5-1": "International Labour Day.",
  "8-15": "Independence Day of India.",
  "10-2": "Birthday of Mahatma Gandhi.",
};

/** The line for a national holiday ("National holiday, one of the four in India. International Labour Day."), or null when the date and type are not one. `type` is the holiday's type code ("CH" = Closed Holiday). */
export function nationalDayNote(month: number, day: number, type: string): string | null {
  const what = type === "CH" ? NATIONAL[`${month}-${day}`] : undefined;
  return what ? `National holiday (one of the four national holidays of India: 26 January, 1 May, 15 August and 2 October). ${what}` : null;
}
