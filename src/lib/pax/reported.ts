// src/lib/pax/reported.ts
//
// THE SECOND LIST THE OMNIBAR ANSWERS FROM. The master directory (public.pax_directory, kept in the PAX panel by the HOD of C&IT and the people the HOD delegates) is not the only record of PAX numbers: every incident raised in IMS with a PAX leaves a sighting
// (ims.location_pax: department, place, PAX, one row per different day; never a person). A number seen on two different days at a place is real enough to answer with, so the omnibar asks BOTH lists: the master's lines as they are, then the reported ones,
// each marked "Reported by IMS users; not yet in the PAX directory" so nobody mistakes it for a checked line. The rule for what counts as reported lives in dsp-shared/paxReported (IMS uses the same one); this file only reads the rows and shapes them.
// The PAX ADMIN PANEL does NOT use this: it edits the master only (loadPaxRows). Reading the second list never fails a question: without the table, or on any error, the answer is simply the master's.
import { reportedLines, PAX_CONFIRM_DAYS, REPORTED_NOTE, type ReportedSighting } from "dsp-shared/paxReported";
import type { PaxRow } from "./matcher";
import { composeLabel } from "./admin/validate";
import { loadPaxRows, type QueryFn } from "./store";

/** IMS's own schema (its IMS_DB_SCHEMA is "ims" in every installation of this intranet). */
const IMS_SCHEMA = "ims";

/** The sightings, totalled over all days: one row for each department, place and PAX, with the number of different days. */
export async function loadReportedSightings(query: QueryFn): Promise<ReportedSighting[]> {
  const rows = await query(
    `SELECT d.name AS dept_name, MAX(s.location) AS location, s.pax_no AS pax_no, COUNT(*) AS days
       FROM ${IMS_SCHEMA}.location_pax s
       JOIN public.departments d ON d.code = s.department_code
      GROUP BY d.name, s.location_key, s.pax_no
     HAVING COUNT(*) >= $1`,
    [PAX_CONFIRM_DAYS],
  );
  return rows.map((r) => ({ deptName: String(r.dept_name ?? ""), location: String(r.location ?? ""), number: String(r.pax_no ?? ""), days: Number(r.days) }));
}

/** The reported numbers as directory rows: not in the master, marked as reported. Their department and place are exactly as reported (curated), and their area is not classified (the area rule belongs to the master's own function). */
export function reportedPaxRows(sightings: readonly ReportedSighting[], master: readonly PaxRow[]): PaxRow[] {
  return reportedLines(sightings, master.map((r) => r.number)).map((l) => ({
    label: composeLabel(l.deptName, l.location),
    deptName: l.deptName,
    location: l.location,
    number: l.number,
    note: REPORTED_NOTE,
    area: "unclassified" as const,
    curated: true,
  }));
}

/** What the omnibar answers from: the master directory, then the reported lines. */
export async function loadAnsweringRows(query: QueryFn): Promise<PaxRow[]> {
  const master = await loadPaxRows(query);
  try {
    return [...master, ...reportedPaxRows(await loadReportedSightings(query), master)];
  } catch {
    return master; // no second list (yet): the master alone answers, as before
  }
}
