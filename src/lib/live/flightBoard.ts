// src/lib/live/flightBoard.ts
//
// TODAY'S FLIGHTS AT ANDAL AIRPORT FROM THE AIRPORT'S OWN LIVE BOARDS (fidslive.in), the BACK-UP of the flights card. My rule, 2026-12-24: the airport's website (kniairport.com, src/lib/live/flights.ts) is the first
// source because it has the whole timetable; when it does not answer, I read the two live boards its own flight page links (the Arrivals board and the Departures board). The boards show TODAY only, one time for
// each flight (the scheduled time, and the revised time when it has changed) and the airport's status word ("On Time", "Landed", "Departed", "Gate Closed", ...). I never mix the two sources in one list: the card says
// which one it is showing.
// HOW THE BOARD IS READ. Each board's page fills its table from one fixed address, which answers the form  mode=arrival|departure  with JSON; its "query.result_object" holds the rows (airline, flight number,
// airport, time, revised time, status). I check every row; a layout that is not the one expected is an error, and I never guess.
import { DateTime } from "luxon";
import { AIRPORT } from "./flights";

export const BOARD_URL = "https://fidslive.in/front/home/get_data";

export interface BoardFlight {
  airline: string;
  /** "6E 918" (the board writes "6E-918"). */
  number: string;
  /** The other airport's city, in capitals and small letters ("Hyderabad"). */
  city: string;
  /** The scheduled time at Durgapur, "HH:mm". */
  time: string;
  /** The revised time, "HH:mm" (the same as `time` when nothing changed). */
  expected: string;
  /** The airport's own status word ("On Time", "Landed", "Departed", "Gate Closed", "Delayed"...), as the board says it. */
  status: string;
}
export interface FlightBoard {
  mode: "board";
  airport: string;
  /** The day the boards are for, in Indian time (YYYY-MM-DD): the day they were read. */
  day: string;
  departures: BoardFlight[];
  arrivals: BoardFlight[];
}

export class BoardError extends Error {}

const validTime = (hm: unknown): hm is string => typeof hm === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(hm);
const mins = (hm: string) => Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3, 5));
const title = (s: string) => s.toLowerCase().replace(/(^|[\s-])([a-z])/g, (_, a, b) => a + b.toUpperCase());
const clean = (v: unknown) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim() : "");

/** I read one board's answer (the text the board's address sent). `mode` says which board it is. */
export function parseBoard(text: string, mode: "arrival" | "departure"): BoardFlight[] {
  const at = text.indexOf('{"query"');
  if (at < 0) throw new BoardError(`The ${mode} board did not send its list.`);
  let data: { query?: { result_object?: unknown }; count?: unknown };
  try { data = JSON.parse(text.slice(at)); } catch { throw new BoardError(`The ${mode} board's answer could not be read.`); }
  const rows = data?.query?.result_object;
  if (!Array.isArray(rows)) throw new BoardError(`The ${mode} board's answer is laid out differently than expected.`);
  const count = Number(data.count);
  if (Number.isFinite(count) && count > rows.length) throw new BoardError(`The ${mode} board's list came in part only.`);
  const statusKey = mode === "arrival" ? "arrival_management_status" : "departure_management_status";
  const out: BoardFlight[] = [];
  for (const row of rows as Array<Record<string, unknown>>) {
    const raw = clean(row?.flight_number), city = clean(row?.airport_name), airline = clean(row?.airline_name), status = clean(row?.[statusKey]);
    const m = /^([A-Z0-9]{2})-?(\d{1,4}[A-Z]?)$/.exec(raw);
    const time = row?.time, expected = row?.delay_time || row?.time;
    if (!m || !city || !airline || !validTime(time) || !validTime(expected) || status.length > 30) throw new BoardError(`A flight of the ${mode} board could not be read.`);
    // a revised time may be later than the scheduled one by up to twelve hours (past midnight too) or earlier by up to three; anything else is not a revision I can believe
    const diff = ((mins(expected) - mins(time) + 1440 + 720) % 1440) - 720;
    if (diff < -180 || diff > 720) throw new BoardError(`A flight of the ${mode} board has an unusable revised time.`);
    out.push({ airline, number: `${m[1]} ${m[2]}`, city: title(city), time, expected, status: status || "On Time" });
  }
  return out.sort((a, b) => a.time.localeCompare(b.time) || a.number.localeCompare(b.number));
}

/** The two boards together. At least one flight must be on them: an empty board on both sides is "not read", never "no flights today". */
export function buildBoard(arrivalText: string, departureText: string, now: DateTime = DateTime.now()): FlightBoard {
  const arrivals = parseBoard(arrivalText, "arrival"), departures = parseBoard(departureText, "departure");
  if (!arrivals.length && !departures.length) throw new BoardError("The airport's live boards list no flights.");
  return { mode: "board", airport: AIRPORT.name, day: now.setZone(AIRPORT.zone).toISODate() as string, departures, arrivals };
}

export const isBoard = (d: unknown): d is FlightBoard => !!d && typeof d === "object" && (d as FlightBoard).mode === "board";

/** The next flight at or after `at` ("HH:mm", Durgapur) by its revised time, among those that have not yet landed or left. */
const FINISHED = /^(landed|departed|cancel+ed|arrived|diverted)/i;
export const boardGone = (f: BoardFlight): boolean => FINISHED.test(f.status);
export function nextOnBoard(list: BoardFlight[], at: string): BoardFlight | null {
  return list.find((f) => !boardGone(f) && f.expected >= at) ?? null;
}
/** The colour family of a status word: done (green), on time (sky), a change or a warning (amber), a loss (rose), anything else (slate). */
export function statusTone(status: string): "done" | "ok" | "warn" | "bad" | "plain" {
  if (/cancel/i.test(status)) return "bad";
  if (/^(landed|departed|arrived)/i.test(status)) return "done";
  if (/delay|late|diver|gate closed|final call/i.test(status)) return "warn";
  if (/on time|boarding|gate open|check/i.test(status)) return "ok";
  return "plain";
}
