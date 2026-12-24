// src/tools/flights/BoardBody.tsx
//
// THE BACK-UP OF THE FLIGHTS CARD: TODAY'S FLIGHTS FROM THE AIRPORT'S OWN LIVE BOARDS (src/lib/live/flightBoard.ts). It is drawn when the airport's website, the first source, does not answer. Two lists as in the
// timetable (leaving Durgapur, reaching Durgapur), but each flight carries the airport's STATUS word, and the card says in a line at the top that this is today only, from the boards, and why. Flights that have
// landed or left are dimmed, the next one of each list is marked, a revised time is shown beside the scheduled one. Nothing typed is sent anywhere.
import React from "react";
import { ExternalLink, PlaneLanding, PlaneTakeoff } from "lucide-react";
import { AIRPORT, FLIGHTS_URL, LIVE_ARRIVALS_URL, LIVE_DEPARTURES_URL, until } from "@/lib/live/flights";
import { boardGone, nextOnBoard, statusTone, type BoardFlight, type FlightBoard } from "@/lib/live/flightBoard";

const TONE: Record<ReturnType<typeof statusTone>, string> = {
  done: "bg-emerald-100 text-emerald-800",
  ok: "bg-sky-100 text-sky-800",
  warn: "bg-amber-100 text-amber-900",
  bad: "bg-rose-100 text-rose-800",
  plain: "bg-slate-100 text-slate-700",
};

function Row({ f, next, kind, now }: { f: BoardFlight; next: boolean; kind: "dep" | "arr"; now: string }) {
  const changed = f.expected !== f.time;
  return (
    <li className={`flex items-baseline gap-4 rounded-xl border px-3 py-3 ${next ? "border-emerald-300 bg-emerald-50" : "border-slate-100 bg-white"} ${boardGone(f) ? "opacity-55" : ""}`} aria-current={next ? "true" : undefined}>
      <span className="w-14 shrink-0 text-lg font-extrabold leading-none tabular-nums text-slate-900">{f.time}</span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-bold leading-snug text-slate-800">{kind === "dep" ? "To" : "From"} {f.city}</span>
        <span className="mt-0.5 block truncate text-xs text-slate-500">{f.airline} {f.number}{changed ? <> · <strong className="text-amber-800">now expected {f.expected}</strong></> : null}</span>
      </span>
      <span className="flex shrink-0 flex-col items-end gap-1">
        <span className={`rounded-full px-2 py-0.5 text-[0.6875rem] font-extrabold ${TONE[statusTone(f.status)]}`}>{f.status}</span>
        {next && <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-[0.6875rem] font-extrabold text-white">Next · {until(now, f.expected)}</span>}
      </span>
    </li>
  );
}

function Column({ title, icon, list, kind, now }: { title: string; icon: React.ReactNode; list: BoardFlight[]; kind: "dep" | "arr"; now: string }) {
  const next = nextOnBoard(list, now);
  return (
    <section aria-label={title}>
      <h4 className="mb-1.5 flex items-center gap-2 text-sm font-extrabold text-slate-800">{icon}{title}<span className="rounded-full bg-slate-100 px-2 text-xs font-bold text-slate-600">{list.length}</span></h4>
      {list.length === 0 ? <p className="rounded-xl border border-dashed border-slate-300 bg-white/70 px-3 py-2 text-sm text-slate-600">None on the board today.</p> : (
        <ol className="space-y-1.5">{list.map((f) => <Row key={`${f.number}-${f.time}`} f={f} next={f === next} kind={kind} now={now} />)}</ol>
      )}
    </section>
  );
}

export function BoardBody({ data, now, readAt }: { data: FlightBoard; now: string; readAt: string }) {
  return (
    <div>
      <p className="mb-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-snug text-amber-900">
        <strong>The airport&apos;s timetable page is not answering just now,</strong> so this is <strong>today&apos;s flights only</strong>, from the airport&apos;s own live boards, read at <strong className="tabular-nums">{readAt}</strong>. For other days, try again later. <strong>{AIRPORT.name}</strong>, {AIRPORT.place} ({AIRPORT.iata}). Times are Indian time. Today it is <strong className="tabular-nums">{now}</strong> at Durgapur.
      </p>
      <div className="grid gap-4 md:grid-cols-2">
        <Column title="Leaving Durgapur" icon={<PlaneTakeoff size={16} aria-hidden="true" className="text-violet-600" />} list={data.departures} kind="dep" now={now} />
        <Column title="Reaching Durgapur" icon={<PlaneLanding size={16} aria-hidden="true" className="text-violet-600" />} list={data.arrivals} kind="arr" now={now} />
      </div>
      <p className="mt-3 text-xs leading-snug text-slate-500">The status words (On Time, Landed, Departed, Gate Closed and the like) are the airport&apos;s own, as its boards show them; I add nothing. The boards can change at any moment and show one time for each flight, so check with the airline on the day of travel.</p>
      <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs font-semibold">
        <a href={LIVE_ARRIVALS_URL} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-violet-700 hover:underline">Live arrivals <ExternalLink size={11} aria-hidden="true" /></a>
        <a href={LIVE_DEPARTURES_URL} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-violet-700 hover:underline">Live departures <ExternalLink size={11} aria-hidden="true" /></a>
        <a href={FLIGHTS_URL} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-violet-700 hover:underline">The airport&apos;s flight page <ExternalLink size={11} aria-hidden="true" /></a>
      </p>
    </div>
  );
}
