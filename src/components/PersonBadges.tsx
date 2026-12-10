// src/components/PersonBadges.tsx
//
// The small badges after a person's name on a card (step 47b): EXE (an executive, as before) and PhD (a non-medical employee on the manual list of employees/honorific.ts).
// A doctor has no PhD badge: the "Dr." before the name and the designation under it already say it. I made PhD a badge and not text added to the name, so the name stays clean
// for Copy, the table, the CSV and the sort order.

import React from "react";

export function PersonBadges({ isExecutive, phd, discipline }: { isExecutive?: boolean; phd?: boolean; discipline?: string | null }) {
  return (
    <>
      {isExecutive && (
        <span className="ml-2 align-middle rounded-sm bg-amber-100 px-1.5 py-0.5 text-[0.625rem] font-bold text-amber-700">
          EXE
        </span>
      )}
      {discipline && (
        <span title="Discipline" className="ml-1.5 align-middle rounded-sm bg-teal-100 px-1.5 py-0.5 text-[0.625rem] font-bold text-teal-700">
          {discipline}
        </span>
      )}
      {phd && (
        <span title="Holds a PhD" className="ml-1.5 align-middle rounded-sm bg-sky-100 px-1.5 py-0.5 text-[0.625rem] font-bold text-sky-700">
          PhD
        </span>
      )}
    </>
  );
}
