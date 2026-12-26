// src/tools/railway/RailwayCard.tsx
//
// THE TRAINS AT DURGAPUR RAILWAY STATION (DGR): I show the mail and express trains first, in two lists (towards Howrah, and away from it), then the local MEMU trains in both directions below them. Each train shows its time at
// Durgapur (the departure, large; the arrival under it), its name and number, where it starts and ends, and the days it runs (Daily, or the weekdays); a special train is marked. The next train of each list that runs today is
// marked and the ones already gone today are dimmed. There are two switches: only the trains that run today, and whether the special trains are shown.
// It is the TIMETABLE (src/lib/live/railway.ts reads RailRadar's station timetable and checks it), not live running status, and the card says so, says when it was fetched, names its source and links the official live enquiry.
// Nothing typed is sent anywhere: the request carries nothing, and the plant's API key never leaves the server.
"use client";

import React, { useEffect, useState } from "react";
import { ExternalLink } from "lucide-react";
import { DateTime } from "luxon";
import { useLive } from "@/hooks/useLive";
import { LiveGate, SourceLine } from "@/components/tools/live/LivePieces";
import { viaOf } from "./routeVia";
import { clock, daysChip, DAYS, filterTrains, NTES_URL, nextTrain, RAILRADAR_SITE, STATION, type Group, type Moment, type Railway, type Train } from "@/lib/live/railway";
import { until } from "@/lib/live/flights";
import { stationLabel } from "./stations";
import { FareBox, ShortForms, type FareFrom } from "./Fares";
import { FareFinder } from "./FareFinder";
import { PREMIUM } from "./premium";

export const RAILWAY_REFRESH_MS = 60 * 60 * 1000;

/** Here I get the time and the day of the week now at Durgapur. */
export const momentNow = (): Moment => { const t = DateTime.now().setZone(STATION.zone); return { hm: t.toFormat("HH:mm"), day: DAYS[t.weekday - 1] }; };

/** The clock of the card. I keep it as the card's own small state, ticking every half minute, so that nothing else redraws the lists. */
export function useClock(): Moment {
  const [t, setT] = useState(momentNow);
  useEffect(() => { const id = setInterval(() => setT((old) => { const n = momentNow(); return n.hm === old.hm && n.day === old.day ? old : n; }), 30_000); return () => clearInterval(id); }, []);
  return t;
}

const TRIM = "supports-[text-box:trim-start_cap_alphabetic]:[text-box:trim-start_cap_alphabetic]";
/** THE HEADROOM OF A TRIMMED TITLE. The trim puts the top of the box at the height of a capital, and a title that is cut with an ellipsis (overflow hidden) would shave whatever stands higher: in Poppins the tops of b, d, h, k, l (4% of the size above a capital), the dot of i and the tops of f and j (10%). So I give the box 0.12 em of room above it and the same amount of negative margin, which leaves the text exactly where it was and lets those tops show. Measured on the card: a render with the clipping on differs from one with it off in the tops of those letters; with the headroom they are the same. */
const HEADROOM = "pt-[0.12em] -mt-[0.12em]";

export type Tone = "express" | "local";
/** I give the local (MEMU) section its own colour (violet) all through: panel, heading, rows and day chips, so that it is told from the express trains at a glance. */
const TONE = {
  express: { row: "border-slate-100 bg-white", chip: "bg-sky-100 text-sky-800", head: "text-slate-900", count: "bg-slate-100 text-slate-600", sub: "text-slate-800", panel: "" },
  local: { row: "border-violet-100 bg-white", chip: "bg-violet-100 text-violet-800", head: "text-violet-900", count: "bg-violet-100 text-violet-700", sub: "text-violet-900", panel: "rounded-2xl border border-violet-200 bg-violet-50/70 p-3 sm:p-4" },
} as const;


/** A station of a train's journey: the name (bold). I pick out a JUNCTION in amber (a tinted, ringed label) because it is where the passenger may change trains; the hover note says so. */
function StationName({ label }: { label: { name: string; junction: boolean } }) {
  return label.junction
    ? <span className="rounded-sm bg-amber-100 px-1 font-bold text-amber-900 ring-1 ring-inset ring-amber-300" title="Junction: several railway lines meet here" data-junction>{label.name}</span>
    : <span className="font-semibold">{label.name}</span>;
}

/** This draws one train. I keep the top of the time and the top of the first line on one row of pixels (the same trimming as the flights card: the room above a capital is trimmed from both, the time let down 0.05 em for Poppins' round digits). */
/** Props: `fares` is the fare button (on by default); `origin` is the station the fares start from, Durgapur unless another tab says so (a train that ends at that station has no fare onward); `extra` is a chip of the caller's own beside the days; `reserved` says the fares of a local train are the reservation system's own and not a hint worked out from the fare table (the Kolkata tab has a few such local trains). */
export function Row({ t, now, next, tone = "express", fares: withFares = true, origin = "DGR", extra, reserved = false }: { t: Train; now: Moment; next: boolean; tone?: Tone; fares?: boolean; origin?: FareFrom; extra?: React.ReactNode; reserved?: boolean }) {
  const c = TONE[tone];
  const premium = PREMIUM[t.label];
  const [fares, setFares] = useState(false);
  // I look up a fare for an express or mail train (or a special) that goes on from Durgapur; for a local (MEMU) train, which is unreserved and has no fare in the reservation system, I work out a HINT from the railway's fare table.
  const hasFares = withFares && t.toCode !== origin;
  const isLocal = t.kind === "local" && !reserved;
  const runsToday = t.days.includes(now.day);
  const gone = runsToday && clock(t) < now.hm;
  const chip = daysChip(t.days);
  const main = t.departure ?? t.arrival;
  const under = t.arrival && t.departure ? `arr ${t.arrival}` : t.departure ? "starts here" : "ends here";
  // I show the two ends of the journey as the full name, the code beside it, and the city and state, because the railway's codes alone are hard to read.
  const from = stationLabel(t.fromCode, t.from), to = stationLabel(t.toCode, t.to);
  return (
    <li data-premium={premium ? t.label : undefined} className={`flex flex-wrap items-baseline gap-3 rounded-xl border px-3 py-2.5 supports-[text-box:trim-start_cap_alphabetic]:items-start ${next ? "border-emerald-300 bg-emerald-50" : premium ? premium.row : c.row} ${gone ? "opacity-55" : ""}`} aria-current={next ? "true" : undefined}>
      <span className="w-[4.25rem] shrink-0">
        <span className={`relative top-[0.05em] block text-lg font-extrabold leading-none tabular-nums text-slate-900 ${TRIM}`}>{main}</span>
        <span className="mt-1 block text-[0.6875rem] font-semibold tabular-nums text-slate-500">{under}</span>
      </span>
      <span className="min-w-0 flex-1">
        <span className={`block truncate text-sm font-bold leading-snug ${c.sub} ${HEADROOM} ${TRIM}`} title={t.name}>{t.name}</span>
        <span className="mt-[calc(0.125rem-0.12em)] block truncate pt-[0.12em] text-xs text-slate-500">{t.number} · {premium ? <span className={`rounded-sm px-1.5 py-px text-[0.625rem] font-extrabold tracking-wide ${premium.badge}`} title={`${t.label}: a premium train`}>{premium.text}</span> : t.label}{viaOf(t.number) && <> · <span data-via-route={viaOf(t.number)!.via} className="font-semibold text-slate-700" title={viaOf(t.number)!.note}>via {viaOf(t.number)!.via}</span></>}</span>
        <span className="mt-0.5 block text-xs leading-snug text-slate-700" data-route>
          <StationName label={from} />&nbsp;<abbr title={`Railway station code ${from.code}`} className="text-[0.6875rem] font-bold text-slate-400 no-underline">({from.code})</abbr>
          <span aria-hidden="true"> → </span><span className="sr-only"> to </span>
          <StationName label={to} />&nbsp;<abbr title={`Railway station code ${to.code}`} className="text-[0.6875rem] font-bold text-slate-400 no-underline">({to.code})</abbr>
        </span>
        {(from.place || to.place) && <span className="block text-[0.6875rem] leading-snug text-slate-500" data-places>{from.place ?? from.name} <span aria-hidden="true">→</span><span className="sr-only"> to </span> {to.place ?? to.name}</span>}
        <span className="mt-1 flex flex-wrap items-center gap-1.5">
          <span title={chip.title} className={`rounded-full px-2 py-0.5 text-[0.6875rem] font-bold ${c.chip}`}>{chip.text}</span>
          {hasFares && <button type="button" aria-expanded={fares} onClick={() => setFares((v) => !v)} className="rounded-full border border-slate-300 bg-white px-2.5 py-0.5 text-[0.6875rem] font-bold text-slate-700 hover:border-rose-300 hover:text-rose-700" data-fares-button>{fares ? (isLocal ? "Hide hint" : "Hide fares") : isLocal ? "₹ Fare hint" : "₹ Fares"}</button>}
          {extra}
          {t.kind === "special" && <span className="rounded-full bg-fuchsia-100 px-2 py-0.5 text-[0.6875rem] font-bold text-fuchsia-800" title="A special train (festival, Puja, Chhath or on demand), not in the regular timetable">Special</span>}
        </span>
      </span>
      {next && <span className="shrink-0 rounded-full bg-emerald-600 px-2 py-0.5 text-[0.6875rem] font-extrabold text-white">Next · {until(now.hm, clock(t))}</span>}
      {/* I let the fares take the whole width of the row (below the time and the details), not the narrow column of the details. */}
      {hasFares && fares && <div className="min-w-0 basis-full"><FareBox number={t.number} local={isLocal} from={origin} /></div>}
    </li>
  );
}

/** `fares` is on for every train of the list, or a function that says it train by train (the Kolkata tab: only a train that has a saved fare gets the button) */
export function Column({ title, list, now, empty, tone, sub, fares = true, origin = "DGR", extra, reserved = false }: { title: string; list: Train[]; now: Moment; empty: string; tone: Tone; sub?: string; fares?: boolean | ((t: Train) => boolean); origin?: FareFrom; extra?: (t: Train) => React.ReactNode; reserved?: boolean }) {
  const next = nextTrain(list, now);
  return (
    // I need min-w-0 here: a grid column may otherwise grow to the width of its longest unbroken line (a long train name) and push the cards past the edge of a phone.
    <section aria-label={title} className="min-w-0">
      <h5 className={`mb-1.5 flex items-center gap-2 text-sm font-extrabold ${TONE[tone].head}`}><span className="min-w-0">{title}</span><span className={`shrink-0 rounded-full px-2 text-xs font-bold ${TONE[tone].count}`}>{list.length}</span></h5>
      {sub && <p className="mb-1.5 text-xs leading-snug text-slate-500">{sub}</p>}
      {list.length === 0 ? <p className="rounded-xl border border-dashed border-slate-300 bg-white/70 px-3 py-2 text-sm text-slate-600">{empty}</p> : (
        // a scrolling list must be reachable by keyboard to be scrolled (the arrow keys), so it takes focus.
        // `relative`: the screen-reader-only words inside the rows are absolutely positioned; without a positioned list around them the list does not clip them, each stays at its place down the (long) list,
        // and together they stretch the scroll area of the whole window by thousands of pixels (a blank, scrollable space under the card).
        // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
        <ol tabIndex={0} aria-label={`${title}: list of trains`} className="relative max-h-[26rem] space-y-1.5 overflow-y-auto pr-1 focus:outline-hidden focus-visible:ring-2 focus-visible:ring-rose-300">
          {list.map((t) => <Row key={`${t.number}-${clock(t)}`} t={t} now={now} next={t === next} tone={tone} fares={typeof fares === "function" ? fares(t) : fares} origin={origin} extra={extra?.(t)} reserved={reserved} />)}
        </ol>
      )}
    </section>
  );
}

// The trains of this column end at Howrah, Sealdah or Kolkata Chitpur (the three Kolkata terminals the rows show), so the heading names them in words ("Kolkata" for Chitpur, so the heading stays on one line) (the rows already show the station codes next to the names) (my rule, 2026-12-24).
const TO_HOWRAH = "Towards Barddhaman and Howrah / Sealdah / Kolkata";
const FROM_HOWRAH = "Towards Asansol and beyond";

function Section({ title, group, now, filters, note, tone = "express" }: { title: string; group: Group; now: Moment; filters: { today: Day2; specials: boolean }; note?: string; tone?: Tone }) {
  const opts = { today: filters.today, specials: filters.specials };
  const east = filterTrains(group.east, opts), west = filterTrains(group.west, opts), other = filterTrains(group.other, opts);
  return (
    <section aria-label={title} className={`mt-5 first:mt-0 ${TONE[tone].panel}`} data-tone={tone}>
      <h4 className={`mb-2 flex items-center gap-2 text-base font-extrabold ${TONE[tone].head}`}>{tone === "local" && <span className="rounded-md bg-violet-600 px-1.5 py-0.5 text-[0.6875rem] font-extrabold tracking-wide text-white">MEMU</span>}{title}</h4>
      {note && <p className="mb-2 text-xs leading-snug text-slate-500">{note}</p>}
      <div className="grid gap-4 md:grid-cols-2">
        <Column title={TO_HOWRAH} list={east} now={now} empty="None with these switches." tone={tone} />
        <Column title={FROM_HOWRAH} list={west} now={now} empty="None with these switches." tone={tone} />
      </div>
      {other.length > 0 && (
        <details className="mt-3 rounded-xl border border-slate-200 bg-white/70 px-3 py-2">
          <summary className="cursor-pointer text-sm font-bold text-slate-700">Other through trains <span className="rounded-full bg-slate-100 px-2 text-xs font-bold text-slate-600">{other.length}</span> <span className="font-normal text-slate-500">(the timetable does not say which way they run past Durgapur; each shows where it starts and ends)</span></summary>
          <ol className="mt-2 space-y-1.5">{other.map((t) => <Row key={`${t.number}-${clock(t)}`} t={t} now={now} next={false} tone={tone} />)}</ol>
        </details>
      )}
    </section>
  );
}

type Day2 = Moment["day"] | null;

export function Switch({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return <button type="button" aria-pressed={on} onClick={onClick} className={`rounded-full border px-3 py-1 text-xs font-bold transition ${on ? "border-rose-400 bg-rose-600 text-white" : "border-slate-200 bg-white text-slate-600 hover:border-rose-300 hover:text-rose-700"}`}>{children}</button>;
}

export function RailwayBody({ data, now, todayOnly = false, specials = true }: { data: Railway; now: Moment; todayOnly?: boolean; specials?: boolean }) {
  const [onlyToday, setOnlyToday] = useState(todayOnly);
  const [withSpecials, setWithSpecials] = useState(specials);
  const filters = { today: onlyToday ? now.day : null, specials: withSpecials };
  return (
    <div>
      <p className="mb-3 rounded-xl border border-rose-100 bg-rose-50 px-3 py-2 text-xs leading-snug text-rose-900">
        <strong>{STATION.name} Railway Station</strong> ({STATION.code}): the trains that stop here, {data.count} in all. Each shows its time <strong>at Durgapur</strong>: the departure in large figures and the arrival under it (a train that starts or ends here shows only one). Times are Indian time; it is <strong className="tabular-nums">{now.hm}</strong> now. The days are the days the train is <strong>at Durgapur</strong>.
      </p>
      <div className="mb-3 flex flex-wrap items-center gap-2" role="group" aria-label="Which trains to show">
        <Switch on={onlyToday} onClick={() => setOnlyToday((v) => !v)}>Only trains that run today</Switch>
        <Switch on={withSpecials} onClick={() => setWithSpecials((v) => !v)}>Special trains</Switch>
      </div>
      <p className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600" data-legend>
        <span><span className="rounded-sm bg-amber-100 px-1 font-bold text-amber-900 ring-1 ring-inset ring-amber-300">Amber</span> = a junction (several lines meet; a place to change trains)</span>
        <span><span className="rounded-sm bg-cyan-600 px-1.5 py-px text-[0.625rem] font-extrabold text-white">VANDE BHARAT</span> <span className="rounded-sm bg-indigo-600 px-1.5 py-px text-[0.625rem] font-extrabold text-white">SHATABDI</span> = the premium trains</span>
        <span><span className="rounded-sm bg-violet-600 px-1.5 py-0.5 text-[0.6875rem] font-extrabold text-white">MEMU</span> violet panel = the local trains</span>
      </p>
      <FareFinder now={now} onlyToday={onlyToday} specials={withSpecials} />
      <Section title="Express and mail trains" group={data.express} now={now} filters={filters} note="Press ₹ Fares on a train for its reserved-class fares from Durgapur to the end of its run (approximate; unreserved fares are not published by the source)." />
      <Section title="Local trains (MEMU)" group={data.local} now={now} filters={filters} tone="local" note="The local passenger trains, in both directions. The reservation system holds no fare for these unreserved trains, so ₹ Fare hint gives an estimate from the railway's published fare table (not a lookup)." />
      <ShortForms />
      <p className="mt-3 text-xs leading-snug text-slate-500">This is the <strong>timetable, not live running status</strong>: it does not show a delay, a cancellation or a platform, and the railway revises timings and runs extra trains, so check on the day. The days of running are worked out from the train&apos;s starting station and moved on to the day it reaches Durgapur; the direction is taken from where each train starts and ends (for a few, from its route), and the trains in the first list include the few that go on to Suri and Malda instead of Howrah. For live running, use the Indian Railways enquiry (NTES) below.</p>
      <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs font-semibold">
        <a href={NTES_URL} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-rose-700 hover:underline">Live running status (NTES, Indian Railways) <ExternalLink size={11} aria-hidden="true" /></a>
        <a href={RAILRADAR_SITE} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-rose-700 hover:underline">RailRadar <ExternalLink size={11} aria-hidden="true" /></a>
      </p>
    </div>
  );
}

export function RailwayCard() {
  const { state, env, error, reload } = useLive<Railway>("/api/live/railway", true, { refreshMs: RAILWAY_REFRESH_MS });
  const now = useClock();
  return (
    <div>
      <LiveGate state={state} error={error} reload={reload} what="the trains">
        {env && (
          <>
            <RailwayBody data={env.data} now={now} />
            <SourceLine env={env} reload={reload} loading={state === "loading"} />
          </>
        )}
      </LiveGate>
    </div>
  );
}
