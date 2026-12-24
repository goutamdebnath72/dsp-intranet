// src/app/api/live/flights/route.ts
//
// The flights to and from Andal Airport, from the airport's own flight page (src/lib/live/flights.ts). I read nothing from the caller: the addresses asked are fixed.
// I check the page; if the airport's site fails or its layout changes, I try the BACK-UP, the airport's own live boards (src/lib/live/flightBoard.ts), which show today's flights with their status. My rule,
// 2026-12-24: the two are never mixed in one list; the answer says which one it is (`mode: "board"` for the boards), and the card says so. If the back-up fails too, I return the last good answer marked as such,
// and with none, the plain failure of the first source. I keep an answer three minutes: a status on the boards changes, and the airport's page is asked at most that often.
import { DateTime } from "luxon";
import { getText, postFormText } from "@/lib/live/http";
import { liveRoute } from "@/lib/live/envelope";
import { FLIGHTS_URL, LIVE_ARRIVALS_URL, LIVE_DEPARTURES_URL, parseFlights, type Flights } from "@/lib/live/flights";
import { BOARD_URL, buildBoard, isBoard, type FlightBoard } from "@/lib/live/flightBoard";

export const dynamic = "force-dynamic";
export const maxDuration = 25;

const form = (mode: "arrival" | "departure") => ({ mode, limit: "50", start_limit: "0" });

export async function GET() {
  return liveRoute<Flights | FlightBoard>({
    key: "flights",
    ttlMs: 3 * 60 * 1000,
    source: "Kazi Nazrul Islam Airport (Andal), flight information page",
    sourceUrl: FLIGHTS_URL,
    sourceLinks: (d) => isBoard(d)
      ? [{ name: "Kazi Nazrul Islam Airport, live arrivals board", url: LIVE_ARRIVALS_URL }, { name: "live departures board", url: LIVE_DEPARTURES_URL }]
      : [{ name: "Kazi Nazrul Islam Airport (Andal), flight information page", url: FLIGHTS_URL }],
    load: async () => {
      try {
        return await parseFlights(await getText(FLIGHTS_URL, { timeoutMs: 8000 }), DateTime.now());
      } catch (first) {
        try {
          const [arrivals, departures] = await Promise.all([postFormText(BOARD_URL, form("arrival"), { timeoutMs: 8000 }), postFormText(BOARD_URL, form("departure"), { timeoutMs: 8000 })]);
          return buildBoard(arrivals, departures, DateTime.now());
        } catch {
          throw first; // the back-up failed too: the first source's reason is the one worth telling
        }
      }
    },
  });
}
