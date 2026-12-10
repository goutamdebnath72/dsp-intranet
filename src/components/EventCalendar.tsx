// src/components/EventCalendar.tsx
"use client";

import React, { useState, useMemo, useRef, useEffect } from "react";
import { DayPicker, Day, DayProps } from "react-day-picker";
import type { CaptionLabelProps as BaseCaptionLabelProps } from "react-day-picker";
import { DateTime } from "luxon";
import {
  ChevronLeft,
  ChevronRight,
  Check,
  CalendarDays,
} from "lucide-react";
import { YearCalendarModal } from "./YearCalendarModal";
import { Tooltip } from "./Tooltip";
import type { FetchedHoliday } from "./PeopleAndEvents";

// I define a local fixed type with displayMonth restored
interface FixedCaptionLabelProps extends BaseCaptionLabelProps {
  displayMonth: Date;
}

interface EventCalendarProps {
  holidays: FetchedHoliday[];
  isLoading: boolean;
}

// I use this hook to parse the API strings into the types I need
function useFormattedHolidays(holidays: FetchedHoliday[]) {
  return useMemo(() => {
    // I cast 'h' to 'any' to handle the 'name' prop from the API
    return holidays.map((h: any) => {
      // --- Timezone fix ---
      // I let Luxon parse the full ISO timestamp from the API.
      // It translates UTC back into your local timezone automatically,
      // correctly shifting December 31, 18:30 UTC back to January 1, 00:00.
      const dt = DateTime.fromISO(h.date).startOf("day");

      return {
        id: h.id,
        // --- Fix: I map the API data to the component props ---
        title: h.name, // I map the API's 'name' to 'title'
        type: h.type, // I pass the type (CH, FH, RH) through
        // --- END FIX ---
        date: dt, // The local DateTime object
        dateObj: dt.toJSDate(), // The JS Date object that react-day-picker needs
      };
    });
  }, [holidays]);
}

// --- Fix: I changed the Color Map to use the API types (CH, FH, RH) ---
const holidayColorMap: { [key: string]: { dot: string; text: string } } = {
  CH: { dot: "holiday-dot-closed", text: "text-red-600" }, // Was "Closed"
  FH: { dot: "holiday-dot-festival", text: "text-blue-600" }, // Was "Festival"
  RH: { dot: "holiday-dot-restricted", text: "text-purple-600" }, // Was "Restricted"
};

const FULL_MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

const CURRENT_CALENDAR_YEAR = DateTime.now().year;

export function EventCalendar({
  holidays: initialHolidays,
  isLoading: initialLoading,
}: EventCalendarProps) {
  // Step 1: I keep track of the currently viewed month
  const [currentMonth, setCurrentMonth] = useState<DateTime>(DateTime.local());
  const [isYearModalOpen, setIsYearModalOpen] = useState(false);
  const [isMonthOpen, setIsMonthOpen] = useState(false);
  const [isYearOpen, setIsYearOpen] = useState(false);
  const headerRef = useRef<HTMLDivElement>(null);
  const yearListRef = useRef<HTMLDivElement>(null);
  const selectedYearButtonRef = useRef<HTMLButtonElement>(null);

  // I compute the year options: the next 4 years down to 1950
  const maxYear = Math.max(CURRENT_CALENDAR_YEAR, currentMonth.year) + 4;
  const yearOptions = useMemo(() => {
    return Array.from({ length: maxYear - 1950 + 1 }, (_, i) => maxYear - i);
  }, [maxYear]);

  // I close the dropdowns on an outside click or the Escape key
  useEffect(() => {
    if (!isMonthOpen && !isYearOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (headerRef.current && !headerRef.current.contains(e.target as Node)) {
        setIsMonthOpen(false);
        setIsYearOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsMonthOpen(false);
        setIsYearOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isMonthOpen, isYearOpen]);

  // I centre the selected year in the year list's scroll container without moving the page scroll
  useEffect(() => {
    if (isYearOpen && yearListRef.current && selectedYearButtonRef.current) {
      const container = yearListRef.current;
      const target = selectedYearButtonRef.current;
      const offsetTop = target.offsetTop - container.offsetTop;
      container.scrollTop =
        offsetTop - container.clientHeight / 2 + target.clientHeight / 2;
    }
  }, [isYearOpen]);

  // Step 2: I create a local cache to hold all fetched holidays across multiple years
  const [allHolidays, setAllHolidays] =
    useState<FetchedHoliday[]>(initialHolidays);

  // Step 3: I keep track of which years are already fetched, to prevent duplicate API calls
  const [fetchedYears, setFetchedYears] = useState<number[]>([
    DateTime.local().year,
  ]);

  // Step 4: dynamic data fetcher. I watch the current year and fetch if it is missing
  React.useEffect(() => {
    const targetYear = currentMonth.year;

    if (!fetchedYears.includes(targetYear)) {
      const fetchMissingYear = async () => {
        try {
          const response = await fetch(
            `/api/holidays/get-by-year?year=${targetYear}`,
          );
          if (response.ok) {
            const responseData = await response.json();

            // I extract the array safely, whether or not the API wrapped it in an object
            const newHolidays = Array.isArray(responseData)
              ? responseData
              : responseData.holidays || responseData.data || [];

            // I append the new year's data to the existing cache
            setAllHolidays((prev) => [...prev, ...newHolidays]);
            // I mark this year as fetched
            setFetchedYears((prev) => [...prev, targetYear]);
          }
        } catch (error) {
          console.error(`Failed to fetch holidays for ${targetYear}:`, error);
        }
      };

      fetchMissingYear();
    }
  }, [currentMonth.year, fetchedYears]);

  // Step 5: I pass the dynamic cache (allHolidays) into the formatter instead of the static props
  const formattedHolidays = useFormattedHolidays(allHolidays);

  const selectedMonthHolidays = useMemo(() => {
    return formattedHolidays
      .filter((h) => h.date.hasSame(currentMonth, "month"))
      .sort((a, b) => a.date.day - b.date.day);
  }, [currentMonth, formattedHolidays]);

  // The rest of the component stays exactly the same from modifiers onwards

  const modifiers = {
    // --- Fix: I use the API types (CH, FH, RH) ---
    isClosed: formattedHolidays
      .filter((h) => h.type === "CH") // Was "Closed"
      .map((h) => h.dateObj),
    isFestival: formattedHolidays
      .filter((h) => h.type === "FH") // Was "Festival"
      .map((h) => h.dateObj),
    isRestricted: formattedHolidays
      .filter((h) => h.type === "RH") // Was "Restricted"
      .map((h) => h.dateObj),
    // --- END FIX ---

    today: DateTime.local().toJSDate(),
  };

  const modifiersClassNames = {
    isClosed: "relative holiday-dot-closed",
    isFestival: "relative holiday-dot-festival",
    isRestricted: "relative holiday-dot-restricted",
    today: "bg-primary-500 text-white rounded-full font-bold",
  };

  const CustomCaptionLabel: React.FC<FixedCaptionLabelProps> = ({
    displayMonth,
  }) => {
    // I convert the picker's JS Date back to Luxon for formatting
    const displayLuxon = DateTime.fromJSDate(displayMonth);
    const monthName = displayLuxon.toFormat("MMMM");
    const yearNumber = displayLuxon.year;

    return (
      <div
        ref={headerRef}
        className="flex items-center justify-center gap-1 absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 select-none z-20"
      >
        {/* Month selector: I keep it completely flat, like the original text; only the cursor turns to a pointer (hand) on hover */}
        <div className="relative inline-flex items-center">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setIsMonthOpen((prev) => !prev);
              setIsYearOpen(false);
            }}
            className="text-lg font-bold text-neutral-800 font-heading cursor-pointer bg-transparent border-none p-0 focus:outline-hidden"
            aria-label="Select month"
            aria-expanded={isMonthOpen}
          >
            {monthName}
          </button>

          {isMonthOpen && (
            <div
              className="absolute left-1/2 -translate-x-1/2 top-full mt-1.5 w-36 bg-white rounded-lg shadow-xl border border-neutral-200 py-1 z-30 max-h-56 overflow-y-auto scrollbar-thin scrollbar-thumb-neutral-300 hover:scrollbar-thumb-neutral-400"
              role="listbox"
              aria-label="Select month"
            >
              {FULL_MONTH_NAMES.map((name, idx) => {
                const monthNum = idx + 1;
                const isSelected = displayLuxon.month === monthNum;
                return (
                  <button
                    key={name}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={(e) => {
                      e.stopPropagation();
                      setCurrentMonth((prev) => prev.set({ month: monthNum }));
                      setIsMonthOpen(false);
                    }}
                    className={`w-full text-left px-3 py-1.5 text-xs sm:text-sm transition-colors flex items-center justify-between cursor-pointer ${
                      isSelected
                        ? "bg-primary-50 text-primary-700 font-semibold"
                        : "text-neutral-700 hover:bg-neutral-100 hover:text-neutral-900"
                    }`}
                  >
                    <span>{name}</span>
                    {isSelected && (
                      <Check size={14} className="text-primary-600 shrink-0" />
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Year selector: I keep it completely flat, like the original text; only the cursor turns to a pointer (hand) on hover */}
        <div className="relative inline-flex items-center">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setIsYearOpen((prev) => !prev);
              setIsMonthOpen(false);
            }}
            className="text-lg font-bold text-neutral-800 font-heading cursor-pointer bg-transparent border-none p-0 focus:outline-hidden"
            aria-label="Select year"
            aria-expanded={isYearOpen}
          >
            {yearNumber}
          </button>

          {isYearOpen && (
            <div
              ref={yearListRef}
              className="absolute left-1/2 -translate-x-1/2 top-full mt-1.5 w-28 bg-white rounded-lg shadow-xl border border-neutral-200 py-1 z-30 max-h-56 overflow-y-auto scrollbar-thin scrollbar-thumb-neutral-300 hover:scrollbar-thumb-neutral-400"
              role="listbox"
              aria-label="Select year"
            >
              {yearOptions.map((yr) => {
                const isSelected = displayLuxon.year === yr;
                return (
                  <button
                    key={yr}
                    ref={isSelected ? selectedYearButtonRef : undefined}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={(e) => {
                      e.stopPropagation();
                      setCurrentMonth((prev) => prev.set({ year: yr }));
                      setIsYearOpen(false);
                    }}
                    className={`w-full text-center px-3 py-1.5 text-xs sm:text-sm transition-colors cursor-pointer ${
                      isSelected
                        ? "bg-primary-50 text-primary-700 font-bold"
                        : "text-neutral-700 hover:bg-neutral-100 hover:text-neutral-900"
                    }`}
                  >
                    {yr}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Full Year Modal Button */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setIsMonthOpen(false);
            setIsYearOpen(false);
            setIsYearModalOpen(true);
          }}
          className="p-1 rounded-md text-neutral-400 hover:text-primary-600 hover:bg-primary-50 transition-colors cursor-pointer"
          title="View Year Calendar"
          aria-label="View Year Calendar"
        >
          <CalendarDays size={18} />
        </button>
      </div>
    );
  };

  const classNames: React.ComponentProps<typeof DayPicker>["classNames"] = {
    root: "bg-white p-4 rounded-lg shadow-sm border border-neutral-200 w-full",
    caption: "flex items-center justify-between mb-3 px-1 relative h-10",
    caption_label: "text-lg font-bold text-neutral-800 font-heading",
    nav: "flex items-center space-x-1",
    nav_button:
      "p-1.5 rounded-md hover:bg-neutral-100 text-neutral-500 hover:text-neutral-700 transition-colors",
    nav_button_previous: "absolute left-2 top-1/2 -translate-y-1/2",
    nav_button_next: "absolute right-2 top-1/2 -translate-y-1/2",
    table: "w-full border-collapse",
    head_row: "flex mb-2",
    head_cell:
      "text-neutral-500 rounded-md font-medium text-[0.8rem] uppercase flex-1 text-center",
    tbody: "space-y-1",
    row: "flex w-full mt-1.5",
    cell: "text-center text-sm p-0 relative flex-1 mx-0.5",
    day: "w-9 h-9 flex items-center justify-center rounded-full hover:bg-primary-100 transition-colors cursor-pointer",
    day_outside: "text-neutral-300 opacity-50",
    day_disabled: "text-neutral-300 opacity-50",
    day_range_middle: "text-primary-600 bg-primary-50 rounded-none",
    day_hidden: "invisible",
  };

  const holidayDotStyle = `
    .rdp-day_today.holiday-dot-closed,
    .rdp-day_today.holiday-dot-festival,
    .rdp-day_today.holiday-dot-restricted {
      color: white !important;
      position: relative;
    }
    .holiday-dot-closed:not(.rdp-day_outside)::after {
      content: ''; position: absolute; bottom: 0.25rem; left: 50%;
      transform: translateX(-50%); width: 0.3125rem; height: 0.3125rem;
      border-radius: 50%; background-color: #ef4444; /* Red */
    }
    .holiday-dot-festival:not(.rdp-day_outside)::after {
      content: ''; position: absolute; bottom: 0.25rem; left: 50%;
      transform: translateX(-50%); width: 0.3125rem; height: 0.3125rem;
      border-radius: 50%; background-color: #3b82f6; /* Blue */
    }
    .holiday-dot-restricted:not(.rdp-day_outside)::after {
      content: ''; position: absolute; bottom: 0.25rem; left: 50%;
      transform: translateX(-50%); width: 0.3125rem; height: 0.3125rem;
      border-radius: 50%; 
      background-color: #9333ea; /* Purple */
    }
    
    /* White dot for today */
    .rdp-day_today.holiday-dot-closed::after,
    .rdp-day_today.holiday-dot-festival::after,
    .rdp-day_today.holiday-dot-restricted::after {
      background-color: white;
    }
  `;

// --- Fix: I handle multiple holidays for the tooltip ---
  function CustomDay(props: DayProps & { modifiers?: { outside?: boolean } }) {
    const dayAsLuxon = DateTime.fromJSDate(props.date);
    
    // In EventCalendar I specifically use 'formattedHolidays'
    const matchingHolidays = formattedHolidays.filter((h) =>
      h.date.hasSame(dayAsLuxon, "day")
    );

    if (matchingHolidays.length > 0 && !props.modifiers?.outside) {
      const combinedTypes = matchingHolidays.map(h => h.type).join(" | ");
      return (
        <Tooltip content={combinedTypes}>
          <Day {...props} />
        </Tooltip>
      );
    }
    return <Day {...props} />;
  }
  // --- END OF CHANGE ---

  const components: any = {
    CaptionLabel: CustomCaptionLabel,
    IconLeft: () => <ChevronLeft className="h-5 w-5" />,
    IconRight: () => <ChevronRight className="h-5 w-5" />,
    Day: CustomDay,
  };

  return (
    <>
      <div className="flex flex-col h-full">
        <style>{holidayDotStyle}</style>

        <DayPicker
          showOutsideDays
          fixedWeeks
          mode="single"
          // I convert the Luxon state to a JS Date at the boundary
          month={currentMonth.toJSDate()}
          // I convert the picker's JS Date back to Luxon state at the boundary
          onMonthChange={(month) => {
            setIsMonthOpen(false);
            setIsYearOpen(false);
            setCurrentMonth(DateTime.fromJSDate(month));
          }}
          modifiers={modifiers}
          classNames={classNames}
          components={components}
          modifiersClassNames={modifiersClassNames}
          weekStartsOn={0}
        />

        {/* Event List Pane */}
        <div className="mt-4 flex-1 min-h-0">
          <h3 className="text-sm font-semibold text-neutral-600 mb-2 px-1">
            Events in {currentMonth.toFormat("LLLL yyyy")}
          </h3>
          <div className="h-32 overflow-y-auto scrollbar-thin scrollbar-thumb-neutral-300 hover:scrollbar-thumb-neutral-400 pr-2 space-y-1.5 pb-1">
            {selectedMonthHolidays.length > 0 ? (
              selectedMonthHolidays.map((holiday) => (
                <div
                  key={holiday.id}
                  className="flex items-center gap-2 text-xs p-1.5 bg-white rounded-sm border shadow-xs"
                >
                  <span
                    className={`font-semibold w-8 text-center shrink-0 ${
                      holidayColorMap[holiday.type]?.text || "text-neutral-500" // <-- This now works (e.g., holidayColorMap["CH"])
                    }`}
                  >
                    {holiday.date.toFormat("dd")}
                  </span>
                  <span className="text-neutral-700 truncate">
                    {holiday.title}{" "}
                    {/* <-- This now works (reads from h.name) */}
                  </span>
                </div>
              ))
            ) : (
              <p className="text-xs text-neutral-400 text-center pt-4">
                No specific events listed for this month.
              </p>
            )}
          </div>
        </div>
      </div>

      {/* I render the Year Calendar Modal here */}
      <YearCalendarModal
        isOpen={isYearModalOpen}
        onClose={() => setIsYearModalOpen(false)}
        year={currentMonth.year} // Pass the primitive number
        holidays={formattedHolidays} // I pass the fully formatted data
      />
    </>
  );
}
