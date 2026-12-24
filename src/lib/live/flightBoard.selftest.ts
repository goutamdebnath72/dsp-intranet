// Run (from the project root): npx tsx --tsconfig tsconfig.selftest.json src/lib/live/flightBoard.selftest.ts
// Checks the BACK-UP of the flights card: the airport's live boards (fixtures/fidslive-*-2026-12-24.txt, read on 24 Dec 2026) are read and checked, and a board laid out otherwise is refused.
import { readFileSync } from "node:fs";
import { DateTime } from "luxon";
import { BoardError, boardGone, buildBoard, isBoard, nextOnBoard, parseBoard, statusTone } from "./flightBoard";

let pass = 0, fail = 0;
const ok = (name: string, c: boolean, d = "") => { if (c) pass++; else { fail++; console.log("FAIL", name, d); } };
const arr = readFileSync("src/lib/live/fixtures/fidslive-arrival-2026-12-24.txt", "utf8"), dep = readFileSync("src/lib/live/fixtures/fidslive-departure-2026-12-24.txt", "utf8");
const NOW = DateTime.fromISO("2026-12-24T13:47:00+05:30"); // when the boards were read
const refuses = (f: () => unknown) => { try { f(); return false; } catch (e) { return e instanceof BoardError; } };

const a = parseBoard(arr, "arrival"), d = parseBoard(dep, "departure");
ok("the arrival board has four flights, in the order of their time: 11:25, 13:05, 16:15, 20:10", a.length === 4 && a.map((x) => x.time).join() === "11:25,13:05,16:15,20:10");
ok("the departure board has four flights: 12:00, 13:50, 16:45, 20:40", d.length === 4 && d.map((x) => x.time).join() === "12:00,13:50,16:45,20:40");
ok("a flight is read whole: IndiGo 6E 918 from Hyderabad at 11:25, status Landed", a[0].airline === "Indigo" && a[0].number === "6E 918" && a[0].city === "Hyderabad" && a[0].expected === "11:25" && a[0].status === "Landed", JSON.stringify(a[0]));
ok("the city is written in capitals and small letters whatever the board has (BENGALURU, Delhi)", a[3].city === "Bengaluru" && a[1].city === "Delhi");
ok("the status word is the airport's own, trimmed: 'Departed ' is 'Departed', 'Gate Closed' and 'On Time' are kept", d[0].status === "Departed" && d[1].status === "Gate Closed" && d[2].status === "On Time");
const board = buildBoard(arr, dep, NOW);
ok("the two boards make one answer marked as the boards', for the day they were read (2026-12-24)", isBoard(board) && board.mode === "board" && board.day === "2026-12-24" && board.arrivals.length === 4 && board.departures.length === 4);
ok("a flight that has landed or left is gone; one that is not is not; at 13:47 the next arrival is the 16:15 and the next departure is the 13:50 (its gate is closed, it has not left)", boardGone(a[0]) && boardGone(d[0]) && !boardGone(a[2]) && boardGone(a[1]) && nextOnBoard(a, "13:47")?.number === "6E 2266" && nextOnBoard(d, "13:47")?.number === "6E 6560" && nextOnBoard(a, "23:00") === null, JSON.stringify(nextOnBoard(d, "13:47")));
ok("status colours: Landed and Departed done, On Time ok, Gate Closed and Delayed a warning, Cancelled bad, an unknown word plain", statusTone("Landed") === "done" && statusTone("Departed") === "done" && statusTone("On Time") === "ok" && statusTone("Gate Closed") === "warn" && statusTone("Delayed") === "warn" && statusTone("Cancelled") === "bad" && statusTone("Whatever") === "plain");
// a revised time shows
const delayed = arr.replace(/("time":"13:05","hour":"13","minute":"05","delay_time":")13:05/, "$113:50");
ok("a revised time is read beside the scheduled one (13:05 now expected 13:50)", parseBoard(delayed, "arrival").find((x) => x.number === "6E 6175")?.expected === "13:50", delayed === arr ? "fixture not changed" : "");
// refusals
ok("an answer without the list is an error", refuses(() => parseBoard("<html>no</html>", "arrival")) && refuses(() => parseBoard('{"query":{}}', "arrival")));
ok("an answer that is not JSON is an error", refuses(() => parseBoard('{"query": oops', "arrival")));
ok("a list that came in part (count above the rows) is an error", refuses(() => parseBoard(arr.replace(/"count":4/, '"count":9'), "arrival")));
ok("a flight number that is not a flight number is an error", refuses(() => parseBoard(arr.replace("6E-918", "???"), "arrival")));
ok("a time that is not a time is an error", refuses(() => parseBoard(arr.replace('"time":"11:25"', '"time":"25:99"'), "arrival")));
ok("a revised time that is twelve hours later, or more than three hours earlier, is an error; a delay past midnight is not", refuses(() => parseBoard(arr.replace(/("time":"16:15","hour":"16","minute":"15","delay_time":")16:15/, "$104:15"), "arrival")) && refuses(() => parseBoard(arr.replace(/("time":"16:15","hour":"16","minute":"15","delay_time":")16:15/, "$112:00"), "arrival")) && parseBoard(arr.replace(/("time":"20:10","hour":"20","minute":"10","delay_time":")20:10/, "$100:30"), "arrival").length === 4);
ok("both boards empty is an error, never 'no flights today'", refuses(() => buildBoard('{"query":{"result_object":[]},"count":0}', '{"query":{"result_object":[]},"count":0}', NOW)));
ok("one board empty and the other not is fine", buildBoard('{"query":{"result_object":[]},"count":0}', dep, NOW).departures.length === 4);
console.log(`flightBoard selftest: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
