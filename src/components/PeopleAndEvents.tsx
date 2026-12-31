// src/components/PeopleAndEvents.tsx
"use client";

import React, { useState, useEffect, useMemo, useRef } from "react"; // I added useRef
import { motion, AnimatePresence, useInView } from "framer-motion"; // I added useInView
import { DateTime } from "luxon";

// I import the child components here
import { PeopleScrollList } from "./PeopleScrollList";
import { usePeopleEvents } from "./usePeopleEvents";
import { lazyComponent } from "@/lib/ui/lazyLoad";
import { PERF } from "@/lib/perf/switches";
// The calendar and the confetti are not on the screen at first, so I fetch them once the page is interactive, not with it (src/lib/perf/switches.js: homeWidgetsLoad)
const ReactConfetti = lazyComponent(() => import("react-confetti"), "default", PERF.homeWidgetsLoad, { loading: "none" });
const PeopleCalendar = lazyComponent(() => import("./PeopleCalendar"), "PeopleCalendar", PERF.homeWidgetsLoad, { label: "Loading the calendar" });
import { DIRECTION } from "@/lib/SCROLL_CONFIG";
import { ZONE } from "@/lib/peopleEvents/rules";
import { SAMPLE_BIRTHDAYS, USE_SAMPLE_LISTS, sampleRetirements } from "@/lib/peopleEvents/sampleLists";
import { LoadingMessage } from "@/components/tools/LoadingMessage";
import SlideTrack from "dsp-shared/SlideTrack"; // the one slow-motion sliding pill of all the apps

export type FetchedHoliday = {
  id: number; // The real HolidayYear row id from the API: the only value
  // I rely on it because it is guaranteed unique per row, unlike date+title, which legitimately
  // collides for the same real holiday's separate FH and RH database rows
  // sharing an identical date and name (a confirmed, intentional data
  // pattern, not an error).
  date: string; // The ISO date string, as it comes from the server
  title: string;
  type: string;
};

const TABS = ["Birthdays", "Calendar", "Retirements", "Silver Jubilee"];

/** Exported for the tests: the tabs in order. */
export const TABS_FOR_TEST: readonly string[] = TABS;

export function PeopleAndEvents() {
  const [activeTab, setActiveTab] = useState<string>(TABS[0]);
  const { data: people, error: peopleError, loading: peopleLoading } = usePeopleEvents();
  const currentMonthShort = people?.monthLabel ?? DateTime.now().setZone(ZONE).toFormat("LLL");
  // Birthdays and Retirements show the sample people with their pictures (src/lib/peopleEvents/sampleLists.ts); Silver Jubilee comes from the database.
  // I memoise this because the scrolling list restarts when the array it is given is a new one.
  const birthdays = useMemo(() => (USE_SAMPLE_LISTS ? SAMPLE_BIRTHDAYS : people?.birthdays ?? []), [people]);
  const retirements = useMemo(() => (USE_SAMPLE_LISTS ? sampleRetirements() : people?.retirements ?? []), [people]);
  const [holidays, setHolidays] = useState<FetchedHoliday[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // --- Confetti Logic (copied from my reference file) ---
  const cardRef = useRef(null);
  const isInView = useInView(cardRef, { once: true, amount: 0.3 });
  const [hasPlayedConfetti, setHasPlayedConfetti] = useState(false);
  // The confetti is on the screen only while the Birthdays tab is the one on top: it is drawn from the moment it starts, ends by itself when its pieces have fallen, and is taken away AT ONCE when another tab is chosen (my request, 2026-12-31).
  // It plays once per visit: coming back to Birthdays does not start it again.
  const [confettiOn, setConfettiOn] = useState(false);

  useEffect(() => {
    // I check that there are any birthdays in the list before playing the confetti
    if (
      isInView &&
      activeTab === "Birthdays" &&
      !hasPlayedConfetti &&
      birthdays.length > 0 // I play it only when somebody has a birthday today
    ) {
      setHasPlayedConfetti(true);
      setConfettiOn(true);
    }
  }, [isInView, activeTab, hasPlayedConfetti, birthdays]);
  useEffect(() => {
    if (activeTab !== "Birthdays") setConfettiOn(false);
  }, [activeTab]);
  // --- End Confetti Logic ---

  // --- My existing, correct logic for fetching holidays ---
  // The holidays are only drawn on the Calendar tab, so I ask for them when that tab is first opened (src/lib/perf/switches.js: holidaysOnCalendarTab); before, they were asked for on every page load although Birthdays shows first
  const holidaysAsked = useRef(false);
  const holidaysWanted = !PERF.holidaysOnCalendarTab || activeTab === "Calendar";
  useEffect(() => {
    if (!holidaysWanted || holidaysAsked.current) return;
    holidaysAsked.current = true;
    const fetchHolidays = async () => {
      setIsLoading(true);
      setError(null);
      try {
        const currentYear = DateTime.local().year;
        const response = await fetch(
          `/api/holidays/get-by-year?year=${currentYear}`
        );

        if (!response.ok) {
          throw new Error("Failed to fetch holidays.");
        }

        const responseData: { holidays: FetchedHoliday[] } =
          await response.json();

        setHolidays(responseData.holidays);
      } catch (err) {
        if (err instanceof Error) {
          setError(err.message);
        } else {
          setError("An unknown error occurred.");
        }
      } finally {
        setIsLoading(false);
      }
    };

    fetchHolidays();
  }, [holidaysWanted]); // Runs once: on mount, or when the Calendar tab is first opened

  return (
    // --- I added ref={cardRef} and overflow-hidden ---
    <div
      ref={cardRef}
      className="relative flex flex-col flex-1 min-h-0 bg-gray-100 rounded-lg border border-neutral-300 overflow-hidden"
    >
      {/* --- I added the confetti render --- */}
      {confettiOn && activeTab === "Birthdays" && (
        <ReactConfetti
          recycle={false}
          onConfettiComplete={() => setConfettiOn(false)}
          numberOfPieces={300}
          className="absolute inset-0 w-full h-full"
          style={{ zIndex: 20, pointerEvents: "none" }}
        />
      )}

      {/* === Tab Navigation === */}
      <SlideTrack
        className="flex border-b border-neutral-300 shrink-0 sticky top-0 bg-gray-100 z-10 px-1 pt-1 h-11 overflow-x-auto overflow-y-hidden [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        role="tablist"
        aria-label="People and events"
        pillClassName="rounded-none border-b-2 border-primary-600 bg-transparent"
      >
        {TABS.map((tab) => (
          <button
            key={tab}
            data-slide-item
            role="tab"
            aria-selected={activeTab === tab}
            onClick={(e) => {
              setActiveTab(tab);
              e.currentTarget.scrollIntoView?.({ inline: "nearest", block: "nearest", behavior: "smooth" });
            }}
            className={`dsp-tap px-3 text-sm font-semibold rounded-t-md h-10 flex items-center shrink-0 whitespace-nowrap ${
              activeTab === tab
                ? "text-primary-600"
                : "text-neutral-500 hover:text-neutral-800 hover:bg-gray-200/50"
            }`}
          >
            <span>
              {tab}
              {tab === "Birthdays" && (
                <span className="font-normal text-neutral-600 ml-1">
                  (Today)
                </span>
              )}
              {(tab === "Retirements" || tab === "Silver Jubilee") && (
                <span className="font-normal text-neutral-600 ml-1">
                  ({currentMonthShort})
                </span>
              )}
            </span>
          </button>
        ))}
      </SlideTrack>

      {/* === Content Area === */}
      <div className="flex-1 min-h-0 overflow-y-auto scrollbar-thin scrollbar-thumb-neutral-300 hover:scrollbar-thumb-neutral-400">
        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.2 }}
            className="h-full"
          >
            {/* === Birthdays Tab (scrolls UP) === */}
            {activeTab === "Birthdays" && (
              <PeopleTab loading={peopleLoading} error={peopleError} ready={USE_SAMPLE_LISTS || !!people}>
                <PeopleScrollList people={birthdays} direction={DIRECTION.UP} kind="birthday" emptyText="No birthdays today." />
              </PeopleTab>
            )}

            {/* === Calendar Tab (This remains correct) === */}
            {activeTab === "Calendar" && (
              <div className="p-4">
                {isLoading && (
                  <LoadingMessage label="Loading the calendar" />
                )}
                {error && (
                  <div className="flex flex-col items-center justify-center h-full min-h-[12.5rem]">
                    <span className="text-sm text-red-600">{error}</span>
                  </div>
                )}
                {!isLoading && !error && (
                  <PeopleCalendar holidays={holidays} isLoading={isLoading} />
                )}
              </div>
            )}

            {/* === Retirements Tab (scrolls DOWN): the farewell is the last day of the month === */}
            {activeTab === "Retirements" && (
              <PeopleTab loading={peopleLoading} error={peopleError} ready={USE_SAMPLE_LISTS || !!people}>
                <PeopleScrollList people={retirements} direction={DIRECTION.DOWN} kind="retirement" emptyText="Nobody retires this month." />
              </PeopleTab>
            )}

            {/* === Silver Jubilee Tab (scrolls DOWN): the 25th year of service is completed this month === */}
            {activeTab === "Silver Jubilee" && (
              <PeopleTab loading={peopleLoading} error={peopleError} ready={!!people}>
                <PeopleScrollList people={people?.jubilee ?? []} direction={DIRECTION.DOWN} kind="jubilee" emptyText="Nobody completes 25 years of service this month." />
              </PeopleTab>
            )}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}

/** I show the state of a list tab here: loading, a sentence when it failed (it names the fix when the database has no dates yet), or the list. */
export function PeopleTab({ loading, error, ready, children }: { loading: boolean; error: string | null; ready: boolean; children: React.ReactNode }) {
  if (!ready && loading) {
    return (
      <LoadingMessage label="Loading the list" />
    );
  }
  if (!ready && error) {
    return (
      <div className="flex items-center justify-center h-full min-h-[12.5rem] px-4 text-center">
        <span className="text-sm text-red-600" role="alert">{error}</span>
      </div>
    );
  }
  return <>{children}</>;
}
