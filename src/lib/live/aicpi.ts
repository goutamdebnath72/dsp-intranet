// src/lib/live/aicpi.ts
//
// THE ALL-INDIA CONSUMER PRICE INDEX FOR INDUSTRIAL WORKERS (AICPI-IW, base 2016 = 100) AND THE DEARNESS ALLOWANCE OF SAIL EMPLOYEES WORKED OUT FROM IT (the CPSE "IDA pattern" of the 2017 pay scales, revised every quarter).
//
// THE INDEX comes from the Labour Bureau (Ministry of Labour and Employment, labourbureau.gov.in), which publishes each month's all-India figure on the last day of the next month. I read the table of its data service
// (CPI_DATA, the one its own dashboard draws from; before 24 Dec 2026 I read a chart on its CPI-IW page and a box on its home page, which its new site no longer has). The months must be one after the other and the figures
// plausible. If the table is no longer laid out so I raise an error and never guess.
//
// THE DA (IDA, 2017 pay scales). I worked it out from the orders of the Department of Public Enterprises (DPE), read for this:
//   * OM No. W-02/0028/2017-DPE(WC)-GL-XIII/17 of 3 Aug 2017, para 7: "100% DA neutralization ... DA as on 01.01.2017 will become zero with link point of AICPI 2001=100, which is 277.33 (average of AICPI for the months of
//     September, October & November, 2016) ... The periodicity of adjustment will be once in three months."
//   * OM F.No. W-02/0039/2017-DPE(WC)-GL-V/20 of 3 Apr 2020: for 1 April 2020 the average of December, January and February is 329.33, the increase over the link point 52, "DA rate 18.7% [52 / 277.33) x 100]".
//   So:  IDA % = ( average index of the three months  -  277.33 ) / 277.33 x 100,  to one decimal place, on the 2001-base index; the quarters are 1 January (September to November), 1 April (December to February),
//   1 July (March to May) and 1 October (June to August).
//   The Labour Bureau's index is now on base 2016, and it is linked to the 2001 base by the factor 2.88; the orders do not print that factor. Checked against the orders: with the 2016-base figures the formula gives 53.42%
//   for 1 January 2026 (the rate in the DPE order circulated by Coal India: 53.4%) and 59.06% for 1 October 2026 (DPE OM No. W-02/0037/2025-DPE(WC)/FTS-14505 of 27 Oct 2026: 59.1%, which also shows that the figure is rounded to
//   the nearest tenth, not cut). Two further quarters, 54.1% (April 2026, OM of 24 April 2026) and 55.7% (July 2026, OM of 17 July 2026), agree with the orders themselves, which I read on DPE's website on 28 Nov 2026 (scanned pictures,
//   read by eye). See aicpi.selftest.ts. THE ORDERS ARE NOW READ FROM DPE'S SITE EVERY TIME THE RECORD IS LOADED (src/lib/live/dpeOrders.ts): a new order appears on the card by itself; the list below is only the fall-back for the orders
//   that are pictures, whose rates a machine cannot read.
// What is NOT established: that SAIL pays exactly this for its employees. It rests on the DPE guidelines SAIL's executives are under, SAIL's agreement of 22 Oct 2021 (reported as giving executives and non-executives the same DA
//   on the same link point) and the figures above; SAIL's own pages could not be read (sail.co.in fails its certificate, the exchange filings refuse access), so SAIL's own circular is the authority. I found nothing that makes SAIL's
//   rule different (no extra factor), and I have invented none.
import { DateTime } from "luxon";
import type { DpeOrder } from "./dpeOrders";

export const ZONE = "Asia/Kolkata";
export const CPI_PAGE = "https://labourbureau.gov.in/consumer-price-index-numbers-for-industrial-workers";
/** The data service the Labour Bureau's own CPI-IW dashboard reads (public, no sign-in): the all-India General Index of every month. */
export const CPI_DATA = "https://labourbureau.gov.in/lb-web-api/api/v1/public/stats/datasets/iw-all-india-index?names=1";
export const DPE_SITE = "https://dpe.gov.in/";

/** The constants of my formula, see above: the factor from base 2016 to base 2001, and the link point (the 2001-base average of September to November 2016) */
export const LINKING_FACTOR = 2.88;
export const LINK_POINT = 277.33;

export interface IndexPoint {
  /** YYYY-MM */
  month: string;
  value: number;
}

export interface Aicpi {
  /** Holds the months from the same month a year before the latest to the latest, oldest first (13 points when the source holds them) */
  points: IndexPoint[];
  /** The quarterly IDA orders read from the Department of Public Enterprises' website, newest first (absent or empty when the site could not be read: the card then has only the list below) */
  orders?: DpeOrder[];
}

export class AicpiError extends Error {}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const monthNo = (m: string): number => MONTHS.findIndex((x) => x.toLowerCase() === m.slice(0, 3).toLowerCase()) + 1;
const ym = (year: number, month: number) => `${year}-${String(month).padStart(2, "0")}`;
const nextMonth = (a: string): string => { const y = Number(a.slice(0, 4)), m = Number(a.slice(5, 7)); return m === 12 ? ym(y + 1, 1) : ym(y, m + 1); };

/**
 * I read the index table of the Labour Bureau's data service (the one its own CPI-IW dashboard uses): every month of the all-India General Index, base 2016 = 100, as rows of
 * [base year, month, year, index]. My rule, 2026-12-24: the Bureau's old pages (a chart in a script, a box on the home page) were replaced by a new site that draws everything from this service,
 * so the pages cannot be read any more; this service is what the new site itself reads. A table that is not laid out as expected is an error, and I never guess.
 */
export function parseDataset(raw: unknown): IndexPoint[] {
  const d = ((raw as { data?: unknown } | null)?.data ?? raw) as { columns?: Array<{ key?: string }>; rows?: unknown[]; total?: number } | null;
  const cols = (d?.columns ?? []).map((c) => c?.key);
  const at = { base: cols.indexOf("base_year_id"), month: cols.indexOf("survey_month"), year: cols.indexOf("survey_year"), value: cols.indexOf("index_value") };
  if (!d || !Array.isArray(d.rows) || Object.values(at).includes(-1)) throw new AicpiError("The Labour Bureau's CPI-IW data no longer has the monthly index table.");
  if (typeof d.total === "number" && d.total > d.rows.length) throw new AicpiError("The Labour Bureau's CPI-IW data came in part only, so it is not used.");
  const out: IndexPoint[] = [];
  for (const row of d.rows) {
    const r = row as unknown[];
    if (String(r[at.base]) !== "2016") continue; // only the 2016-base series
    const m = monthNo(String(r[at.month])), y = Number(r[at.year]), value = Number(r[at.value]);
    if (!m || !(y > 2000 && y < 2100) || !Number.isFinite(value)) throw new AicpiError("A row of the Labour Bureau's CPI-IW table could not be read.");
    out.push({ month: ym(y, m), value });
  }
  if (out.length < 12) throw new AicpiError("The Labour Bureau's CPI-IW table does not hold twelve months.");
  return out;
}

const plausible = (v: number) => Number.isFinite(v) && v > 100 && v < 400;

/**
 * Builds the index of the year that ends on the latest published month, from the Labour Bureau's table (see parseDataset). I pass `now` so the tests can fix today.
 */
export function buildAicpi(dataset: unknown, now: DateTime = DateTime.now().setZone(ZONE)): Aicpi {
  const byMonth = new Map<string, number>();
  for (const p of parseDataset(dataset)) {
    if (byMonth.has(p.month) && byMonth.get(p.month) !== p.value) throw new AicpiError(`The Labour Bureau's table gives two figures for ${p.month}.`);
    byMonth.set(p.month, p.value);
  }
  const months = [...byMonth.keys()].sort();
  for (let i = 0; i < months.length; i++) {
    if (!plausible(byMonth.get(months[i]) as number)) throw new AicpiError(`The index of ${months[i]} is not a plausible figure.`);
    if (i > 0 && nextMonth(months[i - 1]) !== months[i]) throw new AicpiError(`The months of the CPI-IW record are not one after the other (${months[i - 1]}, then ${months[i]}).`);
  }
  const latest = months[months.length - 1];
  // The index of a month is out four to five weeks after it ends, so I treat a record whose latest month is more than three months old as out of date
  const age = now.startOf("month").diff(DateTime.fromISO(`${latest}-01`, { zone: ZONE }), "months").months;
  if (age > 3) throw new AicpiError(`The CPI-IW record is out of date (its latest month is ${latest}).`);
  // Same span as the other one-year charts: from the same month a year before the latest month to the latest (13 months, both ends in)
  const start = ym(Number(latest.slice(0, 4)) - 1, Number(latest.slice(5, 7)));
  const year = months.filter((m) => m >= start);
  if (year.length < 13) throw new AicpiError("The CPI-IW record does not reach back a full year.");
  return { points: year.map((month) => ({ month, value: byMonth.get(month) as number })) };
}

export function validAicpi(a: Aicpi | null | undefined): a is Aicpi {
  return !!a && Array.isArray(a.points) && a.points.length >= 12 && a.points.every((p, i) => /^\d{4}-\d{2}$/.test(p.month) && plausible(p.value) && (i === 0 || nextMonth(a.points[i - 1].month) === p.month));
}

/* ---------------------------------------- the dearness allowance (IDA) ---------------------------------------- */

const r2 = (n: number) => Math.round(n * 100) / 100;
const r1 = (n: number) => Math.round(n * 10 + 1e-9) / 10;

const addMonths = (m: string, n: number): string => {
  const t = Number(m.slice(0, 4)) * 12 + (Number(m.slice(5, 7)) - 1) + n;
  return ym(Math.floor(t / 12), (t % 12) + 1);
};

/** I work a quarter's DA out from three months: those that end two months before the quarter begins (1 October: June, July, August; 1 January: September, October, November) */
export function monthsOfQuarter(startsOn: string): [string, string, string] {
  const m = startsOn.slice(0, 7);
  return [addMonths(m, -4), addMonths(m, -3), addMonths(m, -2)];
}

export interface IdaWork {
  /** The day the quarter's DA is payable from, YYYY-MM-DD, and the three months I work it out from */
  startsOn: string;
  months: [string, string, string];
  /** Holds the average of the three figures (base 2016), that average on the 2001 base, and its increase over the link point */
  average: number;
  linked: number;
  increase: number;
  /** I keep the percentage to the hundredth, and the DA to one decimal place, as the orders print it */
  exact: number;
  rate: number;
  /** How many of the three months are published; in a projection I take the rest at the latest figure */
  known: number;
}

/** Returns the DA that an average of three months' index (base 2016) gives, with every step of the work shown */
export function idaFromAverage(average: number): { linked: number; increase: number; exact: number; rate: number } {
  const linked = average * LINKING_FACTOR;
  const increase = linked - LINK_POINT;
  const exact = (increase / LINK_POINT) * 100;
  return { linked: r2(linked), increase: r2(increase), exact: r2(exact), rate: r1(exact) };
}

/** Returns the DA of the quarter that begins on `startsOn`, from a record that holds its three months; null when it does not */
export function idaForQuarter(points: IndexPoint[], startsOn: string): IdaWork | null {
  const months = monthsOfQuarter(startsOn);
  const have = new Map(points.map((p) => [p.month, p.value]));
  const vals = months.map((m) => have.get(m));
  if (vals.some((v) => v === undefined)) return null;
  const average = (vals as number[]).reduce((a, b) => a + b, 0) / 3;
  return { startsOn, months, average: r2(average), ...idaFromAverage(average), known: 3 };
}

/** I work out a quarter whose months are not all published yet as if those not yet published stand at the latest figure (a projection, and the card says so); null when even its first month is not published */
export function idaProjected(points: IndexPoint[], startsOn: string): IdaWork | null {
  if (!points.length) return null;
  const last = points[points.length - 1];
  const months = monthsOfQuarter(startsOn);
  const have = new Map(points.map((p) => [p.month, p.value]));
  let known = 0;
  const vals = months.map((m) => { const v = have.get(m); if (v !== undefined) { known++; return v; } return m > last.month ? last.value : NaN; });
  if (vals.some((v) => Number.isNaN(v)) || known === 0) return null;
  const average = vals.reduce((a, b) => a + b, 0) / 3;
  return { startsOn, months, average: r2(average), ...idaFromAverage(average), known };
}

/** Returns the first day of the quarter (1 Jan, 1 Apr, 1 Jul, 1 Oct) that a date is in, and the quarter after it */
export function quarterOf(today: DateTime): { startsOn: string; next: string } {
  const t = today.setZone(ZONE);
  const m = Math.floor((t.month - 1) / 3) * 3 + 1;
  const start = DateTime.fromObject({ year: t.year, month: m, day: 1 }, { zone: ZONE });
  return { startsOn: start.toISODate() as string, next: start.plus({ months: 3 }).toISODate() as string };
}

/** I list the quarters of the record, oldest first, from the first whose three months are published to the one after the latest (the last may be a projection) */
export function quartersOf(points: IndexPoint[], today: DateTime): IdaWork[] {
  const out: IdaWork[] = [];
  if (!points.length) return out;
  const { next } = quarterOf(today);
  for (let q = DateTime.fromISO(`${points[0].month}-01`, { zone: ZONE }).startOf("month"); (q.toISODate() as string) <= next; q = q.plus({ months: 1 })) {
    const iso = q.toISODate() as string;
    if (![1, 4, 7, 10].includes(q.month)) continue;
    const w = idaForQuarter(points, iso) ?? (iso === next ? idaProjected(points, iso) : null);
    if (w) out.push(w);
  }
  return out;
}

/** Returns the rupees of DA on a basic pay at a rate, to the nearest rupee; the pay slip is the authority on how SAIL rounds it */
export function idaAmount(basicPay: number, rate: number): number {
  return Math.floor((basicPay * rate) / 100 + 0.5 + 1e-9);
}

/** How much DA one more point of the AICPI-IW (base 2016) adds to the percentage, which I take as 2.88 / 277.33 x 100 */
export const PERCENT_PER_POINT = r2((LINKING_FACTOR / LINK_POINT) * 100);

/** The quarterly rates of the Department of Public Enterprises' orders that I have read by eye (most are scanned pictures that a machine cannot read); the orders on DPE's website are read by the server as well (dpeOrders.ts) and the card uses whichever it has */
export const IDA_ANNOUNCED = [
  { from: "2025-10-01", rate: 51.8, order: "DPE OM No. W-02/0037/2025-DPE(WC)/FTS-14505 dated 29 October 2025" },
  { from: "2026-01-01", rate: 53.4, order: "DPE OM No. W-02/0037/2025-DPE(WC)/FTS-14505, as circulated by Coal India Limited on 6 March 2026" },
  { from: "2026-04-01", rate: 54.1, order: "DPE OM No. W-02/0037/2025-DPE(WC)/FTS-14505 dated 24 April 2026" },
  { from: "2026-07-01", rate: 55.7, order: "DPE OM No. W-02/0037/2025-DPE(WC)/FTS-14505 dated 17 July 2026" },
  { from: "2026-10-01", rate: 59.1, order: "DPE OM No. W-02/0037/2025-DPE(WC)/FTS-14505 dated 27 October 2026" },
] as const;
/** The date I last compared the list above with what DPE has put on its website */
export const IDA_ANNOUNCED_CHECKED = "2026-11-28";

/** Returns the announced rate for a quarter, when the list has it */
export function announcedFor(startsOn: string): (typeof IDA_ANNOUNCED)[number] | null {
  return IDA_ANNOUNCED.find((a) => a.from === startsOn) ?? null;
}

export interface Announcement {
  /** The rate of the order, or null when there is an order but its rate has not been read (a picture that is not in my list) */
  rate: number | null;
  /** The order in words, for the card */
  order: string;
  /** The order's PDF on DPE's website, when the server found it */
  pdf: string | null;
  /** True when DPE's website lists the order */
  onSite: boolean;
  /** My list's rate, when it differs from the one read from the site (a re-issued order): the card says so */
  listed: number | null;
}

const longDay = (iso: string): string => DateTime.fromISO(iso, { zone: ZONE }).toFormat("d LLLL yyyy");

/**
 * What the orders say about the quarter that begins on `startsOn`: from DPE's website (the order's PDF, and its rate when the PDF has text) and from my hand list (the rates I read from pictures). A rate read from the site's text wins
 * over my list (it is the later reading of the order itself). Null when neither has an order for the quarter.
 */
export function announcementFor(startsOn: string, orders: DpeOrder[] | undefined): Announcement | null {
  const hand = announcedFor(startsOn);
  const site = (orders ?? []).find((o) => o.from === startsOn) ?? null;
  if (!hand && !site) return null;
  const rate = site?.rate ?? hand?.rate ?? null;
  let order = hand?.order ?? "";
  if (site && site.rate !== null && site.omNo) order = `DPE OM No. ${site.omNo}${site.omDate ? ` dated ${longDay(site.omDate)}` : ""}`;
  else if (!hand && site) order = `DPE's order, put on its website on ${longDay(site.postedOn)} (a scanned picture: open it to read the rate)`;
  return { rate, order, pdf: site?.pdf ?? null, onSite: !!site, listed: site && site.rate !== null && hand && hand.rate !== site.rate ? hand.rate : null };
}
