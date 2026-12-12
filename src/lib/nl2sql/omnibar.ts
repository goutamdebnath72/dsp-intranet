// src/lib/nl2sql/omnibar.ts
//
// The omnibar's employee questions now go through the language model, which writes the read-only SQL.
//
// Order of events for a question typed in the omnibar (semantic mode):
//   1. Holiday questions that the existing deterministic holiday parser recognises are answered by it,
//      exactly as before (a separate, verified feature; it is not a filter on employee questions).
//   2. EVERYTHING else is handed to the model, with no keyword gate. The model decides:
//        - an employee question  -> SQL -> answer (count / people cards / table), with "Understood as",
//          the SQL, the departments covered and a tick/cross;
//        - not about employees (circulars, policies ...) -> the app falls through to circular search;
//        - about employees but needs data we do not hold (salary ...) -> a plain explanation;
//        - ambiguous -> a clarifying question.
//   3. Safety net: if the model path is unavailable (provider limit or outage) or cannot produce a working
//      query, the previous rule-based employee engine answers instead, so I never let the omnibar go dark.
//
// Kill switch: NL2SQL_OMNIBAR_ENABLED=false sends employee questions to the previous engine only.

import type { AnalyticsPayload } from "@/lib/employees/analytics";
import type { EmployeeResult } from "@/lib/search/employeeSearch";
import type { LlmFn, PipelineResult, SqlClient } from "./types";
import type { Nl2SqlExtras } from "./clientTypes";
import { buildSourceInfo, emptyScheduleAnswer, pendingScheduleNote, scheduleAsked, ticketLookupNote, ticketsAsked, unconfirmedNote } from "./circularSources";
import { comparisonVerdict } from "./rankingCheck";
import { peopleHeadline } from "./medicalCadre";
import { COKE_OVEN_REFRACTORY_CODE, finishDepartmentNote, resolveDepartmentWords, type DepartmentWordResult } from "./departmentWords";
import { holidayLine } from "@/lib/holidays/bareDate";
import { answerPhd } from "./phdHolders";
import { dateAsked, emptyDateNote } from "./healthDates";
import { healthHeadline } from "./healthHeadline";
import { answerDegreeQuestion } from "@/lib/qualifications/degreeAnswer";
import { isDoctorPerson, isPhdHolder, titleFor, withTitlesInRows } from "@/lib/employees/honorific";
import { formatDepartmentDisplay } from "@/lib/employees/sailDepartments";
import { disciplineOfTicket } from "@/lib/hospital/discipline";
import { presentPeople, withCohortInHint } from "./seniorityDisplay";
import { withoutBlindScope } from "@/lib/employees/unresolvedScope";
import { resolveDisplay, formatCell, type ResolvedDisplay } from "./display";
import { PAGE_SIZE } from "./paging";
import type { QueryResultData } from "./types";
import { answerFromVerified, answerQuestion, type PipelineExtra } from "./pipeline";
import { loadLogRow, logResult } from "./log";
import { guardSql } from "./guard";
import { runReadOnly } from "./executor";
import { computeDepartmentScope } from "./scope";
import { finderUnderstoodAs, planFinder, type FinderInput } from "./rosterFinder";
import { isReasonCode, retryHint, verifiedMinConfirms, type AnswerSource, type ReasonCode } from "./learning";
import { friendlyUnanswerable } from "@/lib/search/dataGapRule";
import { maskPno } from "@/lib/security/maskPno";
import { stepAllowed } from "@/records/scope";
import { doctorDegreesAsked, domainById } from "@/records/domains";
import type { ScopeId } from "@/records/types";

export type OmnibarPayload = AnalyticsPayload & {
  nl2sql?: Nl2SqlExtras;
  /** Says which route produced this answer; the footer's Yes/No is recorded against it. */
  source?: AnswerSource;
  /** Is 1 for the first answer and 2 for the second attempt after a "No" ... */
  attempt?: number;
  /** The nl2sql_log row to rate, which I also keep for explanations and clarifying questions that carry no SQL. */
  feedbackLogId?: number | null;
  /** Set when the structured data cannot answer this ("unanswerable"); the route may then try the circulars before showing the explanation (step 38c). */
  unanswerable?: boolean;
};

/** Describes a "No" on an earlier answer, which asks for another attempt. */
export interface RetryInfo {
  /** The nl2sql_log row of the rejected answer; null when it was not model-written (holiday, old engine, circular). */
  logId: number | null;
  reason: ReasonCode | null;
  note: string | null;
  /** The attempt number of the answer that was rejected (1 = the first answer). */
  attempt: number;
}

/**
 * I read a retry request from the search URL: ra = attempt number of the rejected answer (if ra is present, it means
 * "this is a retry"), rl = its nl2sql_log id, rr = the reason code, rn = the person's own words.
 */
export function parseRetry(sp: URLSearchParams): RetryInfo | null {
  const attempt = Number(sp.get("ra"));
  if (!sp.has("ra") || !Number.isInteger(attempt) || attempt < 1 || attempt > 9) return null;
  const logId = Number(sp.get("rl"));
  const reason = sp.get("rr");
  const note = (sp.get("rn") || "").trim().slice(0, 300);
  return {
    logId: Number.isInteger(logId) && logId > 0 ? logId : null,
    reason: isReasonCode(reason) ? reason : null,
    note: note || null,
    attempt,
  };
}

/** My limit: after this many attempts the system stops and records the case for review. */
export const MAX_ATTEMPTS = 3;

export interface OmnibarDeps {
  enabled: boolean;
  llm: LlmFn;
  withClient: <T>(fn: (c: SqlClient) => Promise<T>) => Promise<T>;
  /** Returns the existing deterministic holiday answer, or null when the question is not a holiday question. */
  holiday: (q: string) => Promise<AnalyticsPayload | null>;
  /** Handles a question about the hospital OPD (days, doctors, open or closed, timings). I answer it from the hospital data with no model call (step 51a); null when the question is not about it. Optional, so older callers need nothing. */
  hospital?: (q: string) => Promise<AnalyticsPayload | null>;
  /** Handles a question about the PAX directory (step 63a): the land-line numbers of the departments and places. I read them from public.pax_directory with the application's OWN connection, never the model's read-only client and never the nlq schema; null when the question is not a PAX question. Optional, so older callers need nothing. */
  pax?: (q: string) => Promise<AnalyticsPayload | null>;
  /** Handles a request to CHANGE employee data (step 66a). The HOD of C&IT, and an executive he has authorised, get the employee manager; everybody else, logged in or not, gets one plain sentence. Returns null when the sentence is not such a request. */
  employeeAdmin?: (q: string, ticket: string | null) => Promise<AnalyticsPayload | null>;
  /** Gives the date of birth or date of joining of an employee (step 65b): ONLY the HOD of C&IT may know them. He gets an answer; everybody else, logged in or not, gets one plain sentence; null when the sentence is not about an employee. The person is the LOGIN's ticket (`userKey`), never anything typed. Optional, so older callers need nothing. */
  dates?: (q: string, ticket: string | null) => Promise<AnalyticsPayload | null>;
  /** Handles a question about the FIRST DIGITS of executives' CUG numbers ("executives whose CUG number does not start with 943479"). I read it by rules and answer it with the application's own code for a signed-in executive, never with the model (src/lib/contact/cugPattern.ts); null when the sentence is not such a question. */
  cugPattern?: (q: string, ticket: string | null) => Promise<AnalyticsPayload | null>;
  /** Handles a request to CHANGE the PAX directory (step 64a): "add new pax number", "delete pax 42046", "delegate pax to ...". The editor opens for the HOD C&IT and for an executive he authorised; for anybody else a plain message says why not. The person is the login's ticket (`userKey`), never anything typed. Optional, so older callers need nothing. */
  paxAdmin?: (q: string, ticket: string | null) => Promise<AnalyticsPayload | null>;
  /** Handles a request to manage HOLIDAYS: "manage holidays", "holiday admin", "seed holiday", "clear holiday". */
  holidayAdmin?: (q: string, ticket: string | null) => Promise<AnalyticsPayload | null>;
  /** Handles a request to manage CIRCULARS: "circular management", "post circular", "upload circular", "new circular". */
  circularAdmin?: (q: string, ticket: string | null) => Promise<AnalyticsPayload | null>;
  /** Handles a request to manage ANNOUNCEMENTS: "announcement management", "post announcement", "publish announcement", "announcement admin". */
  announcementAdmin?: (q: string, ticket: string | null) => Promise<AnalyticsPayload | null>;
  /** Handles a request to view or manage the CONTACT ACCESS LOG: "access log management", "contact access log admin", "access log". */
  accessLogAdmin?: (q: string, ticket: string | null) => Promise<AnalyticsPayload | null>;
  /** Handles a request to authorise or withdraw the ADMINS and SUPER ADMINS of IMS: "ims access management", "authorise ims admin", "withdraw ims super admin". */
  imsAccessAdmin?: (q: string, ticket: string | null) => Promise<AnalyticsPayload | null>;
  /** Handles the MANAGEMENT PAGE ("management", "admin"): it lists the titles of the management tools this person may open. It asks nobody for anything unless the sentence IS such a request; someone not signed in, or without authority, gets one plain sentence. */
  managementHub?: (q: string, ticket: string | null) => Promise<AnalyticsPayload | null>;
  /** The previous rule-based employee engine, kept as my safety net. */
  legacy: (q: string) => Promise<AnalyticsPayload | null>;
  /** How many different people must confirm an answer before I serve it without the model. */
  verifiedMin: number;
  /**
   * Front-path gate (src/lib/search/frontGate.ts): the question cannot be an employee question, so I skip the model (and the
   * old engine) and let the app continue with circular search. The holiday parser and verified answers still go first.
   */
  skipModel?: boolean;
  /** The tickets of the PhD holders (employees/honorific.ts DR_TICKETS when absent); the tests give their own (step 56b). */
  phdTickets?: readonly string[];
  /** The FIXED SELECTION the reader made (src/records/scope.ts). "auto" (the default) lets every path run as before; a chosen one runs only its own paths, with the line made its own by the domain's cue word. */
  scope?: ScopeId;
}

// These are the columns the person card already shows; the codes appear in brackets after the designation / department.
const CARD_SHOWS = new Set(["ticket_no", "name", "designation", "department", "sail_pno", "cohort", "discipline", "id", "department_code", "designation_code"]);

/** Every OTHER column the answer returned goes on the person's card as a labelled chip, because I do not want anything the SQL returned to be lost on the cards. */
export function withExtraFields(people: EmployeeResult[], display: ResolvedDisplay | null, rows: any[]): EmployeeResult[] {
  if (!display) return people;
  const extra = display.columns.filter((c) => !CARD_SHOWS.has(c.key));
  if (!extra.length) return people;
  const byTicket = new Map<string, any>();
  for (const r of rows) byTicket.set(String(r?.ticket_no ?? "").trim(), r);
  return people.map((p) => {
    const r = byTicket.get(String(p.ticketNo ?? "").trim());
    if (!r) return p;
    const fields = extra
      .filter((c) => r[c.key] !== null && r[c.key] !== undefined && r[c.key] !== "")
      .map((c) => ({ label: c.label, value: formatCell(r[c.key], c.kind) }));
    return fields.length ? { ...p, extraFields: fields } : p;
  });
}

/**
 * Builds the person cards for one page of an answer's rows ("Show more"): the same cards as the first page (codes, extra-field chips).
 * `labelColumns` is the column titles the page already shows, [{key, label}]; display.ts sanitises it like any other hint.
 */
export async function peoplePage(client: SqlClient, data: QueryResultData, labelColumns?: unknown): Promise<EmployeeResult[]> {
  let people = await peopleFor(client, data.rows.map((r) => String(r.ticket_no)));
  people = withDisplayCodes(people, data.columns, data.rows);
  const hz = presentPeople(data.columns, data.rows, people);
  const display = resolveDisplay({ columns: labelColumns }, hz.columns, hz.rows, true);
  return withExtraFields(people, display, hz.rows);
}

/** When the answer includes the department / designation CODE (the person asked for it), I put the code on that person's card. */
export function withDisplayCodes(people: EmployeeResult[], columns: string[], rows: any[]): EmployeeResult[] {
  const wantDept = columns.includes("department_code");
  const wantDesig = columns.includes("designation_code");
  if (!wantDept && !wantDesig) return people;
  const byTicket = new Map<string, any>();
  for (const r of rows) byTicket.set(String(r?.ticket_no ?? "").trim(), r);
  return people.map((p) => {
    const r = byTicket.get(String(p.ticketNo ?? "").trim());
    if (!r) return p;
    const out: EmployeeResult = { ...p };
    if (wantDept && r.department_code != null) out.departmentCode = String(r.department_code);
    if (wantDesig && r.designation_code != null) out.designationCode = String(r.designation_code);
    return out;
  });
}

// ---- people cards ------------------------------------------------------------------------------

function maskMobile(m: string | null): string | null {
  if (!m) return null;
  const digits = m.replace(/\D/g, "");
  if (digits.length < 4) return "xxxx";
  return `${digits.slice(0, 6)}${"x".repeat(Math.max(0, digits.length - 6))}`;
}
function maskEmail(e: string | null): string | null {
  if (!e) return null;
  const at = e.indexOf("@");
  if (at <= 0) return "xxxxxx";
  return `xxxxxx${e.slice(at)}`;
}

function rowToEmployee(r: any): EmployeeResult {
  return {
    id: r.user_id || `roster:${r.id}`,
    type: "employee",
    name: r.name,
    ticketNo: String(r.ticket_no || "").trim(),
    sailPNo: maskPno(r.sail_pno), // masked because the P.No. is also the first password
    designation: r.designation_title || null,
    designationTrack: r.designation_track || null,
    isDoctor: isDoctorPerson(r.designation_track, r.doctor_override) || undefined,
    title: titleFor(r.ticket_no, r.designation_track, r.doctor_override),
    phd: isPhdHolder(r.ticket_no, r.designation_track, r.doctor_override) || undefined,
    discipline: isDoctorPerson(r.designation_track, r.doctor_override) ? disciplineOfTicket(r.ticket_no) ?? undefined : undefined,
    department: formatDepartmentDisplay(r.dept_name),
    mobileMasked: maskMobile(r.contactNo || null),
    emailMasked: maskEmail(r.email || null),
    hasMobile: !!r.contactNo,
    hasEmail: !!r.email,
    isExecutive: r.cohort === "executive",
    matchKind: "id",
    score: 0,
  } as EmployeeResult;
}

/**
 * The omnibar's people cards need more than the four columns the model selects (P.No, contact flags,
 * the executive badge, the id used by the masked "reveal" button), so I look them up here, by ticket
 * number, in the order the model's SQL returned them (its seniority order). Contact values are masked
 * exactly as the existing search masks them; the real values still come only through the existing
 * reveal endpoint. This runs with the application's normal database role, not the model's read-only one.
 */
export async function peopleFor(client: SqlClient, tickets: string[]): Promise<EmployeeResult[]> {
  const unique = Array.from(new Set(tickets.map((t) => String(t).trim()).filter(Boolean))).slice(0, 100);
  if (!unique.length) return [];
  const res = await client.query(
    `SELECT er.id, er.ticket_no, er.sail_pno, er.name, er.cohort, er.user_id,
            dg.title AS designation_title, dg.track AS designation_track, (to_jsonb(er) ->> 'doctor_override')::boolean AS doctor_override, sd.name AS dept_name, u."contactNo" AS "contactNo", u.email
       FROM public.employee_roster er
       JOIN public.designation_grade dg ON dg.id = er.designation_grade_id
       LEFT JOIN public.sail_department sd ON sd.id = er.sail_department_id
       LEFT JOIN public."user" u ON u.id = er.user_id
      WHERE er.ticket_no = ANY($1::text[])
      ORDER BY array_position($1::text[], er.ticket_no::text)`,
    [unique],
  );
  return res.rows.map(rowToEmployee);
}

// ---- mapping a model answer onto the shapes the omnibar already renders -----------------------------

type Ok = Extract<PipelineResult, { ok: true }>;

export function toPayload(res: Ok, people: EmployeeResult[] | null, userKey: string | null, attempt = 1): OmnibarPayload {
  const { total, truncated } = res.data;
  const rawRows = res.data.rows;
  // The internal rank never reaches a screen, table or CSV: it becomes "Position in grade" (executives) or blank (see seniorityDisplay.ts).
  const presented = presentPeople(res.data.columns, rawRows, people);
  const columns = presented.columns;
  // A doctor's name is shown with "Dr." before it (the stored name has none), in the table and the CSV as well as on the card.
  const rows = withTitlesInRows(presented.rows, people);
  const extras: Nl2SqlExtras = {
    logId: res.logId,
    userKey,
    sql: res.sql,
    confidence: res.confidence,
    attempts: res.attempts,
    elapsedMs: res.elapsedMs,
    scope: res.scope && res.scope.total > 0 ? { departments: res.scope.departments.map((d) => d.name), total: res.scope.total } : null,
    ...(res.source === "cache" ? { verifiedBy: res.verifiedBy } : {}),
    ...(attempt > 1 ? { retryAttempt: attempt } : {}),
  };
  const tag = { source: res.source as AnswerSource, attempt, feedbackLogId: res.logId };
  const table = { columns, rows, total, truncated };
  // How to show it: I use the model's suggestion, verified against the real result (or a layout chosen from the data's shape).
  // Every column the SQL returned stays visible. A single plain number needs no table.
  const hasPeopleList = columns.includes("ticket_no") && !!people;
  const tableRequested = /\b(table|tabular|spreadsheet|grid)\b/i.test(String((res as any).question ?? ""));
  const display = resolveDisplay(withCohortInHint((res as any).display, columns), columns, rows, hasPeopleList, { tableRequested });
  extras.display = display;
  if (display) extras.table = table;
  if (res.data.pageable && truncated && res.logId != null) extras.canPage = true;

  // a list of people
  if (columns.includes("ticket_no") && people) {
    const verdictText = comparisonVerdict(String((res as any).question ?? ""), rawRows as any, people);
    return {
      kind: "count",
      count: verdictText ? undefined : total,
      // A comparison ("who is more senior, A or B") STATES its answer, computed from the data and never by the model. The sentence
      // is then the whole headline, because a bare row count above it ("2") would be a number with nothing to say what it counts.
      answer: verdictText ?? peopleHeadline(total, truncated, people),
      people: withExtraFields(people, display, rows),
      ...(() => { const h = healthHeadline(String((res as any).question ?? ""), res.data.columns, rawRows as any); return h ? { headline: h } : {}; })(),
      listTruncated: truncated,
      interpretation: res.understoodAs,
      nl2sql: extras,
      ...tag,
    };
  }

  // a single number
  if (rows.length === 1 && columns.length === 1) {
    const v = Number(rows[0][columns[0]]);
    if (Number.isFinite(v)) {
      return { kind: "count", count: v, answer: res.understoodAs, nl2sql: extras, ...tag };
    }
  }

  // a single row with executive/non-executive count breakdown
  if (rows.length === 1) {
    const execCol = columns.find((c) => /^executives?$/i.test(c) || (/executives?/i.test(c) && !/non/i.test(c)));
    const nonExecCol = columns.find((c) => /non[\s_-]?exec/i.test(c));
    if (execCol && nonExecCol) {
      const exec = Number(rows[0][execCol] ?? 0);
      const nonExec = Number(rows[0][nonExecCol] ?? 0);
      const totalCol = columns.find((c) => /^(total|count)$/i.test(c));
      const sum = totalCol ? Number(rows[0][totalCol] ?? (exec + nonExec)) : (exec + nonExec);
      if (Number.isFinite(sum) && sum >= 0) {
        extras.table = table;
        return {
          kind: "count",
          count: sum,
          answer: `${sum.toLocaleString()} ${sum === 1 ? "person" : "people"} found: ${exec.toLocaleString()} ${exec === 1 ? "executive" : "executives"} and ${nonExec.toLocaleString()} non-executive${nonExec === 1 ? "" : "s"}.`,
          interpretation: res.understoodAs,
          nl2sql: extras,
          ...tag,
        };
      }
    }
  }

  // anything else: a table (or a chart)
  extras.table = table;
  return {
    kind: "total",
    count: total,
    answer: `${total.toLocaleString()} ${total === 1 ? "row" : "rows"}.`,
    interpretation: res.understoodAs,
    nl2sql: extras,
    ...tag,
  };
}

const isInfrastructureFailure = (msg: string) => /could not be reached|could not prepare/i.test(msg);

// ---- the flow ------------------------------------------------------------------------------------

const GIVE_UP_MESSAGE =
  "I still could not get this right after a few tries. Your feedback has been saved for the team. Try rephrasing the question, or search the documents instead.";

/** The note under an answer whose department word was resolved (step 55a). I count the Coke Oven Refractory people from the directory; if that fails, no number is said. */
async function noteFor(words: DepartmentWordResult | null, deps: OmnibarDeps): Promise<string | undefined> {
  if (!words?.note) return undefined;
  let people: number | null = null;
  if (words.cokeOven) {
    people = await deps
      .withClient(async (c) => Number((await c.query(`SELECT count(*)::int AS n FROM nlq.employees WHERE department_code = ${COKE_OVEN_REFRACTORY_CODE}`)).rows[0]?.n))
      .catch(() => null);
  }
  return finishDepartmentNote(words.note, people !== null && Number.isFinite(people) ? people : null);
}

export async function runOmnibar(typed: string, userKey: string | null, deps: OmnibarDeps, retry: RetryInfo | null = null): Promise<OmnibarPayload | null> {
  let q = typed; // the question as searched; a department word may be replaced by the rows it means (step 55a)
  let departmentWords: DepartmentWordResult | null = null;
  const attempt = retry ? retry.attempt + 1 : 1;
  const tagLegacy = (p: AnalyticsPayload | null): OmnibarPayload | null => (p ? { ...p, source: "legacy", attempt } : null);

  if (!deps.enabled) return tagLegacy(await deps.legacy(q).catch(() => null));

  // ---- a "No" on an earlier answer: I choose a DIFFERENT way to answer, from the person's reason ----
  if (retry) {
    if (retry.reason === "wanted_documents") return null; // different route: the app continues with circular search
    if (retry.attempt >= MAX_ATTEMPTS) return { kind: "clarify", answer: GIVE_UP_MESSAGE, source: "none", attempt };
  }

  // THE READER'S FIXED SELECTION (src/records): under "Everything" every path below runs as it always did; under a chosen selection only that selection's own paths run, on the line made its own.
  const scope: ScopeId = deps.scope ?? "auto";
  const may = (step: Parameters<typeof stepAllowed>[1]) => stepAllowed(scope, step);
  const ownLines = (line: string): string[] => domainById(scope)?.scopeLines(line) ?? [line];
  // These are the forms of the line the selection's engine is given, tried in order until one answers.
  const firstAnswer = async <T,>(line: string, fn: (l: string) => Promise<T | null>): Promise<T | null> => {
    for (const l of ownLines(line)) {
      const r = await fn(l).catch(() => null);
      if (r) return r;
    }
    return null;
  };

  if (!retry) {
    // 0-----. the MANAGEMENT PAGE: "management", "admin", "management page". I put it first: the page lists the tools, and each tool's own request below is checked again when a title is opened.
    const managementHub = deps.managementHub ? await deps.managementHub(q, userKey).catch(() => null) : null;
    if (managementHub) return { ...managementHub, source: "holiday", attempt };

    // 0----. a request to CHANGE employee data (step 66a): "add new employee", "edit employee record", "change dob of X", "delete employee 498880", "delegate employee editing to X".
    // The sentence is read first (pure) and an action word has to LEAD it, so a question about employees never lands here; only such a sentence asks who the person is.
    const employeeAdmin = deps.employeeAdmin ? await deps.employeeAdmin(q, userKey).catch(() => null) : null;
    if (employeeAdmin) return { ...employeeAdmin, source: "holiday", attempt };

    // 0---. the date of birth / date of joining of an employee (step 65b): ONLY the HOD of C&IT; everybody else gets a plain refusal and the database is not asked for the dates.
    // It comes FIRST on purpose: a question about somebody's dates is settled before any other route sees it.
    const dates = may("dates") && deps.dates ? await deps.dates(q, userKey).catch(() => null) : null;
    if (dates) return { ...dates, source: "holiday", attempt };

    // 0--a. a question about the FIRST DIGITS of executives' CUG numbers: the model is never given the digits, so it would refuse; plain code reads the sentence and the application's own connection tests the digits (a signed-in executive only; the numbers stay masked).
    const cugPattern = may("cugPattern") && deps.cugPattern ? await deps.cugPattern(q, userKey).catch(() => null) : null;
    if (cugPattern) return { ...cugPattern, source: "nl2sql", attempt };

    // 0--. a request to CHANGE the PAX directory (step 64a): the sentence is read first (pure), and only such a sentence asks who the person is. It comes before the question about the directory below.
    const paxAdmin = deps.paxAdmin ? await deps.paxAdmin(q, userKey).catch(() => null) : null;
    if (paxAdmin) return { ...paxAdmin, source: "holiday", attempt };

    // 0--b. a request to manage HOLIDAYS: "manage holidays", "holiday admin", "seed holiday 2026", "clear holiday 2026".
    const holidayAdmin = deps.holidayAdmin ? await deps.holidayAdmin(q, userKey).catch(() => null) : null;
    if (holidayAdmin) return { ...holidayAdmin, source: "holiday", attempt };

    // 0--c. a request to manage CIRCULARS: "circular management", "post circular", "upload circular", "new circular".
    const circularAdmin = deps.circularAdmin ? await deps.circularAdmin(q, userKey).catch(() => null) : null;
    if (circularAdmin) return { ...circularAdmin, source: "holiday", attempt };

    // 0--d. a request to manage ANNOUNCEMENTS: "announcement management", "post announcement", "publish announcement", "announcement admin".
    const announcementAdmin = deps.announcementAdmin ? await deps.announcementAdmin(q, userKey).catch(() => null) : null;
    if (announcementAdmin) return { ...announcementAdmin, source: "holiday", attempt };

    // 0--e. a request to view/manage CONTACT ACCESS LOG: "access log management", "contact access log admin", "access log".
    const accessLogAdmin = deps.accessLogAdmin ? await deps.accessLogAdmin(q, userKey).catch(() => null) : null;
    if (accessLogAdmin) return { ...accessLogAdmin, source: "holiday", attempt };

    // 0--f. a request to authorise or withdraw the admins and super admins of IMS: "ims access management", "authorise ims admin".
    const imsAccessAdmin = deps.imsAccessAdmin ? await deps.imsAccessAdmin(q, userKey).catch(() => null) : null;
    if (imsAccessAdmin) return { ...imsAccessAdmin, source: "holiday", attempt };

    // 0-. a question about the PAX directory (step 63a): "pax number of fire service", "who has 42046", "pax numbers outside plant", "pax not working". I answer it from Telecom's list, no model call.
    //     It comes BEFORE the hospital route because the word "pax" is explicit ("pax number of hospital opd" is a PAX question, not an OPD one); it takes nothing without a clear PAX signal (src/lib/pax/matcher.ts).
    //     I tag it "holiday" for the feedback record, like the hospital's: the feedback table's list of sources has no PAX entry.
    const pax = may("pax") && deps.pax ? await firstAnswer(q, deps.pax) : null;
    if (pax) return { ...pax, source: "holiday", attempt };

    // 0. a question about the hospital OPD: answered from the hospital data, no model call (step 51a). It needs an explicit OPD cue, so it does not take holiday or employee questions.
    //    I tag it "holiday" for the feedback record, because the feedback table's list of sources has no "hospital" yet.
    // Under Degrees the hospital's list of doctors and their qualifications answers ONE kind of line, and only that: the degrees of the doctors ("list the degrees of the doctors"); nothing else of the hospital runs there.
    const hospital = (may("hospital") || (scope === "degrees" && doctorDegreesAsked(q))) && deps.hospital ? await firstAnswer(q, deps.hospital) : null;
    if (hospital) return { ...hospital, source: "holiday", attempt };

    // 0b. "who are the PhD holders": answered from the list of PhD holders I keep by hand (employees/honorific.ts), no model call, never in the words of a circular (step 56b).
    const phd = !may("phd") ? null : await answerPhd(q, { withClient: deps.withClient, exec: { rowLimit: PAGE_SIZE } }, deps.phdTickets).catch(() => null);
    if (phd?.kind === "none") return { kind: "count", count: 0, answer: phd.text, source: "nl2sql", attempt };
    if (phd?.kind === "people") return okToPayload(phd.res, userKey, deps, attempt, phd.note);

    // 0c. a question about the DEGREES themselves ("what are the post graduate degrees in engineering", "is MD a postgraduate degree", "what is mtech"): answered from the table of degrees, no model call, and never about people (step 61a).
    const degrees = may("degrees") ? ownLines(q).map((l) => answerDegreeQuestion(l)).find((r) => r) ?? null : null;
    if (degrees) return { kind: "count", answer: degrees.summary, hospital: degrees.card, source: "nl2sql", attempt };

    // 1. holiday questions keep their deterministic answer.
    const holiday = may("holiday") ? await firstAnswer(q, deps.holiday) : null;
    if (holiday) return { ...holiday, source: "holiday", attempt };

    // 1b. a department word with more than one meaning is RESOLVED, not asked (step 55a): "refractory" = its three rows, "garage" = the Plant Garage (the township garage is closed).
    const words = may("departmentWords") ? resolveDepartmentWords(q) : null;
    if (words?.closed) return { kind: "count", count: 0, answer: words.closed, source: "nl2sql", attempt };
    if (words?.question) q = words.question;
    departmentWords = words;

    // 2. a VERIFIED answer (confirmed at least once, never rejected) is re-run, with no model call.
    const verified = !may("verified") ? null : await answerFromVerified(q, userKey, { llm: deps.llm, withClient: deps.withClient, exec: { rowLimit: PAGE_SIZE } }, deps.verifiedMin).catch(() => null);
    if (verified) return okToPayload(verified, userKey, deps, attempt, await noteFor(departmentWords, deps));
  }

  // 2b. front-path gate: not an employee question, so I do not spend a model call on it (the app continues with circular search).
  if (deps.skipModel && !retry) return null;
  // A chosen selection that is not about people never reaches the model that writes employee SQL.
  if (!may("model")) return null;

  // A RETRY searches the original question again, and I resolve its department words the same way (step 55a).
  if (retry) {
    const again = resolveDepartmentWords(q);
    if (again?.closed) return { kind: "count", count: 0, answer: again.closed, source: "nl2sql", attempt };
    if (again?.question) q = again.question;
    departmentWords = again;
  }

  // 3. the model writes the SQL (on a retry it is told what was rejected and why).
  let extra: PipelineExtra | undefined;
  if (retry) {
    const prior = retry.logId ? await deps.withClient((c) => loadLogRow(c, retry.logId as number)).catch(() => null) : null;
    extra = { retryOf: retry.logId, rejectedSql: prior?.sql ? [prior.sql] : [], hint: retryHint(retry.reason, retry.note) };
  }
  const res = await answerQuestion(q, userKey, { llm: deps.llm, withClient: deps.withClient, exec: { rowLimit: PAGE_SIZE } }, extra);

  if (res.ok) return okToPayload(res, userKey, deps, attempt, await noteFor(departmentWords, deps));

  switch (res.kind) {
    case "out_of_scope":
      return null; // not an employee question, so the app continues with circular search
    case "clarify":
    case "unanswerable":
      return {
        kind: "clarify",
        answer: res.kind === "unanswerable" ? friendlyUnanswerable(res.message) : res.message,
        ...(res.kind === "unanswerable" ? { unanswerable: true } : {}),
        ...(res.understoodAs && res.kind === "unanswerable" ? { interpretation: res.understoodAs } : {}),
        source: "nl2sql",
        attempt,
        feedbackLogId: res.logId,
      };
    default: {
      const old = tagLegacy(await deps.legacy(q).catch(() => null));
      if (old) return old;
      if (isInfrastructureFailure(res.message)) return null; // provider down: I let circular search still work
      return { kind: "clarify", answer: res.message, source: "nl2sql", attempt, feedbackLogId: res.logId };
    }
  }
}

async function okToPayload(res: Ok, userKey: string | null, deps: OmnibarDeps, attempt: number, departmentNote?: string): Promise<OmnibarPayload> {
  let people: EmployeeResult[] | null = null;
  // A health check-up SCHEDULE (nlq.health_checkups) is shown as the table it is -- ticket, name, department, DATE, circular -- not as person
  // cards, which would show who but not when.
  const isSchedule = /\bhealth_checkups\b/i.test(String(res.sql ?? ""));
  if (res.data.columns.includes("ticket_no") && !isSchedule) {
    const tickets = res.data.rows.map((r) => String(r.ticket_no));
    people = await deps.withClient((c) => peopleFor(c, tickets)).catch(() => null);
    if (people) people = withDisplayCodes(people, res.data.columns, res.data.rows);
  }
  const payload = toPayload(res, people, userKey, attempt);
  // A schedule question with NO row ("ticket 228757 in the January 2025 schedule" when that ticket is only in January 2026) is not just "0 rows":
  // I say which schedules exist, so the person can see whether the month was wrong or the person is not on the list.
  if (isSchedule && res.data.total === 0) {
    const have = await deps
      .withClient(async (c) => (await c.query(`SELECT DISTINCT schedule, schedule_year, schedule_month_no FROM nlq.health_checkups ORDER BY schedule_year, schedule_month_no`)).rows as Array<{ schedule: string }>)
      .catch(() => null);
    // A question about a TICKET that matches nothing is never a dead end: I say who the ticket belongs to and which schedules it IS on.
    const asked = ticketsAsked(String((res as { question?: unknown }).question ?? ""), String(res.sql ?? ""));
    const askedLabel = scheduleAsked(String(res.sql ?? ""));
    const person = asked.length ? await ticketLookupNote((sql, params) => deps.withClient(async (c) => (await c.query(sql, params)).rows as Array<Record<string, unknown>>), asked, askedLabel) : null;
    if (have) {
      payload.answer = emptyScheduleAnswer({ person, askedLabel, have: have.map((h) => h.schedule) });
      if (payload.nl2sql) payload.nl2sql.plainAnswer = true; // a sentence, not a count, so the screen does not draw its big "0" above it
    }
    // a schedule whose circular was uploaded but could not be read yet: I say so, so the person knows why it is missing
    const pending = await pendingScheduleNote((sql, params) => deps.withClient(async (c) => (await c.query(sql, params)).rows as Array<Record<string, unknown>>));
    if (have && pending) payload.answer += ` ${pending}`;
    // A DATE with no check-up: I say what kind of day it was and which dates the month's list has (step 61a).
    const dayAsked = dateAsked(String(res.sql ?? ""));
    if (have && dayAsked) {
      const dayNote = await emptyDateNote((sql, params) => deps.withClient(async (c) => (await c.query(sql, params)).rows as Array<Record<string, unknown>>), dayAsked);
      if (dayNote) payload.answer = payload.answer.replace(/^Nothing was found\.\s*/, "") ? `${dayNote} ${payload.answer.replace(/^Nothing was found\.\s*/, "")}` : dayNote;
    }
  }
  // The circular(s) the answer was read from, for the "Source" line (a click opens the circular at the page of the people listed). The
  // system looks them up and the model is not asked; if anything goes wrong there is simply no source line.
  if (isSchedule && res.data.total > 0 && payload.nl2sql) {
    const info = await buildSourceInfo(res.data.columns, res.data.rows as Array<Record<string, unknown>>, (sql, params) => deps.withClient(async (c) => (await c.query(sql, params)).rows as Array<Record<string, unknown>>)).catch(() => ({ sources: [], unconfirmed: [] as string[] }));
    if (info.sources.length) {
      payload.nl2sql.sources = info.sources;
      // Who is not confirmed against HR is said ONLY when it applies, because a column of "Yes" on every row would be noise for nearly every answer.
      const note = unconfirmedNote(info.unconfirmed, res.data.rows.length);
      if (note) payload.nl2sql.sourceNote = note;
    }
  }
  if ((res as { spellingNote?: string }).spellingNote && payload.nl2sql) payload.nl2sql.spellingNote = (res as { spellingNote?: string }).spellingNote;
  if (departmentNote && payload.nl2sql) payload.nl2sql.departmentNote = departmentNote;
  return payload;
}

/**
 * THE DEPARTMENT & DESIGNATION FINDER (src/lib/nl2sql/rosterFinder.ts): the reader picked a department and/or a designation, so the list is a fixed SQL template with no model call. It takes the SAME road as a model-written
 * answer from the guard onward (the read-only executor, the log row, the people cards, the masking at the route's boundary, "Show more" paging), so it behaves like every other list of people.
 */
export async function runRosterFinder(input: FinderInput, userKey: string | null, deps: Pick<OmnibarDeps, "withClient">): Promise<OmnibarPayload> {
  const started = Date.now();
  const plan = planFinder(input);
  if (!plan.ok) return { kind: "clarify", answer: plan.reason, source: "none", attempt: 1 };
  const g = guardSql(plan.sql);
  if (!g.ok) return { kind: "clarify", answer: "That list could not be prepared.", source: "none", attempt: 1 };
  const w = plan.wanted;
  // The names (for the sentence), the rows and the departments covered are independent, so I ask for them TOGETHER, not one after the other (each trip to the database is ~100 ms).
  const namesP = deps
    .withClient(async (c) => {
      const d = w.departmentId !== null ? (await c.query(`SELECT name FROM nlq.departments WHERE id = ${w.departmentId}`)).rows[0] : null;
      const t = w.gradeId !== null ? (await c.query(`SELECT title FROM nlq.designations WHERE id = ${w.gradeId}`)).rows[0] : null;
      return { departmentName: d?.name ? formatDepartmentDisplay(String(d.name)) : null, gradeTitle: t?.title ? String(t.title) : null };
    })
    .catch(() => ({ departmentName: null as string | null, gradeTitle: null as string | null }));
  const dataP = deps.withClient((c) => runReadOnly(c, g.sql, { rowLimit: PAGE_SIZE }));
  const scopeP = deps.withClient((c) => computeDepartmentScope(c, g.sql)).catch(() => null);
  dataP.catch(() => undefined); // an early return below must not leave a rejection unhandled
  const names = await namesP;
  if ((w.departmentId !== null && !names.departmentName) || (w.gradeId !== null && !names.gradeTitle)) return { kind: "clarify", answer: "That department or designation is not in the directory.", source: "none", attempt: 1 };
  const understoodAs = finderUnderstoodAs({ ...names, name: w.name });
  const question = [names.gradeTitle ?? "Employees", names.departmentName ? `in ${names.departmentName}` : "", w.name ? `named like ${w.name}` : ""].filter(Boolean).join(" ");
  const [data, scope] = await Promise.all([dataP, scopeP]);
  const logId = await deps
    .withClient((c) => logResult(c, { userKey, question, sql: g.sql, understoodAs, confidence: "high", ok: true, error: null, rowTotal: data.total, elapsedMs: Date.now() - started, attempts: 0, source: "nl2sql" }))
    .catch(() => null);
  if (data.total === 0) return { kind: "count", count: 0, answer: `Nobody was found for "${question}". Try another designation, or leave one of the two lists on "Any".`, source: "nl2sql", attempt: 1, feedbackLogId: logId };
  return okToPayload({ ok: true, question, sql: g.sql, understoodAs, confidence: "high", data, scope, source: "nl2sql", attempts: 0, elapsedMs: Date.now() - started, logId }, userKey, deps as OmnibarDeps, 1);
}

/**
 * THE MANAGEMENT REQUESTS, in one place: the management page ("management", "admin") and the six management tools' own requests (employee, PAX directory, holiday, circular, announcement, contact access log).
 * Each reads the sentence first (pure) and asks the database who is asking only for a sentence that IS its request. The search route tries them FIRST (answerAdminFast below), before anything slow: the name checks
 * and the language-model router would otherwise make a page that is only a list wait for them. The chain still has them too, for a request that got past the early try (a retry).
 */
function adminResponders(): Pick<OmnibarDeps, "managementHub" | "employeeAdmin" | "paxAdmin" | "holidayAdmin" | "circularAdmin" | "announcementAdmin" | "accessLogAdmin" | "imsAccessAdmin"> {
  return {
    managementHub: async (qq, ticket) => {
      const { answerManagementHub } = await import("@/lib/facility/hub");
      const { authoritiesForTicket, nameOfTicket } = await import("@/lib/facility/hubAccess");
      const { getDb } = await import("@/lib/db");
      return answerManagementHub(qq, ticket, { authorities: async (t) => authoritiesForTicket(await getDb(), t), nameOf: async (t) => nameOfTicket(await getDb(), t) });
    },
    employeeAdmin: async (qq, ticket) => {
      // The employee manager (step 66a, src/lib/employees/admin/omnibar.ts): the sentence is read first (pure), and I ask the database only for a sentence that IS such a request.
      const { answerEmployeeAdmin } = await import("@/lib/employees/admin/omnibar");
      const { authorityForTicket } = await import("@/lib/employees/admin/access");
      const { nameOfTicket } = await import("@/lib/pax/admin/access");
      const { getDb } = await import("@/lib/db");
      return answerEmployeeAdmin(qq, ticket, { authority: async (t) => authorityForTicket(await getDb(), t), nameOf: async (t) => nameOfTicket(await getDb(), t) });
    },
    paxAdmin: async (qq, ticket) => {
      // The editor of the PAX directory (step 64a, src/lib/pax/admin/omnibar.ts): the sentence is read first, and I ask the database only for a sentence that IS such a request.
      const { answerPaxAdmin } = await import("@/lib/pax/admin/omnibar");
      const { authorityForTicket, nameOfTicket } = await import("@/lib/pax/admin/access");
      const { getDb } = await import("@/lib/db");
      return answerPaxAdmin(qq, ticket, { authority: async (t) => authorityForTicket(await getDb(), t), nameOf: async (t) => nameOfTicket(await getDb(), t) });
    },
    holidayAdmin: async (qq, ticket) => {
      const { answerHolidayAdmin } = await import("@/lib/holidays/admin/omnibar");
      const { authorityForTicket, nameOfTicket } = await import("@/lib/holidays/admin/access");
      const { getDb } = await import("@/lib/db");
      return answerHolidayAdmin(qq, ticket, { authority: async (t) => authorityForTicket(await getDb(), t), nameOf: async (t) => nameOfTicket(await getDb(), t) });
    },
    circularAdmin: async (qq, ticket) => {
      const { answerCircularAdmin } = await import("@/lib/circulars/admin/omnibar");
      const { authorityForTicket, nameOfTicket } = await import("@/lib/circulars/admin/access");
      const { getDb } = await import("@/lib/db");
      return answerCircularAdmin(qq, ticket, { authority: async (t) => authorityForTicket(await getDb(), t), nameOf: async (t) => nameOfTicket(await getDb(), t) });
    },
    announcementAdmin: async (qq, ticket) => {
      const { answerAnnouncementAdmin } = await import("@/lib/announcements/admin/omnibar");
      const { authorityForTicket, nameOfTicket } = await import("@/lib/announcements/admin/access");
      const { getDb } = await import("@/lib/db");
      return answerAnnouncementAdmin(qq, ticket, { authority: async (t) => authorityForTicket(await getDb(), t), nameOf: async (t) => nameOfTicket(await getDb(), t) });
    },
    accessLogAdmin: async (qq, ticket) => {
      const { answerAccessLogAdmin } = await import("@/lib/accessLog/admin/omnibar");
      const { authorityForTicket, nameOfTicket } = await import("@/lib/accessLog/admin/access");
      const { getDb } = await import("@/lib/db");
      return answerAccessLogAdmin(qq, ticket, { authority: async (t) => authorityForTicket(await getDb(), t), nameOf: async (t) => nameOfTicket(await getDb(), t) });
    },
    imsAccessAdmin: async (qq, ticket) => {
      const { answerImsAccessAdmin } = await import("@/lib/imsAccess/admin/omnibar");
      const { authorityForTicket, nameOfTicket } = await import("@/lib/imsAccess/admin/access");
      const { getDb } = await import("@/lib/db");
      return answerImsAccessAdmin(qq, ticket, { authority: async (t) => authorityForTicket(await getDb(), t), nameOf: async (t) => nameOfTicket(await getDb(), t) });
    },
  };
}

/** Answers the management page, or one of the tools' own requests, at once (null for any other sentence): the first of them that reads the sentence as its own wins, in the same order as in the chain. */
export async function answerAdminFast(q: string, userKey: string | null): Promise<OmnibarPayload | null> {
  const r = adminResponders();
  for (const k of ["managementHub", "employeeAdmin", "paxAdmin", "holidayAdmin", "circularAdmin", "announcementAdmin", "accessLogAdmin", "imsAccessAdmin"] as const) {
    const payload = await r[k]?.(q, userKey).catch(() => null);
    if (payload) return { ...payload, source: "holiday", attempt: 1 } as OmnibarPayload;
  }
  return null;
}

/** This is the entry point used by the search route: it wires the real model, database and existing engines. */
export async function answerOmnibar(q: string, userKey: string | null, retry: RetryInfo | null = null, opts: { skipModel?: boolean; scope?: ScopeId } = {}): Promise<OmnibarPayload | null> {
  const { chatLlm } = await import("./llm");
  const { withDefaultClient } = await import("./db");
  return runOmnibar(q, userKey, {
    enabled: process.env.NL2SQL_OMNIBAR_ENABLED !== "false",
    verifiedMin: verifiedMinConfirms(),
    skipModel: opts.skipModel,
    scope: opts.scope,
    llm: chatLlm(),
    withClient: withDefaultClient,
    ...adminResponders(),
    dates: async (qq, ticket) => {
      // The date of birth / date of joining of an employee: ONLY the HOD of C&IT (step 65b, src/lib/peopleEvents/datesLookup.ts). `ticket` is the LOGIN's (the route ignores the one in the URL); the sentence is read first,
      // and I ask the people directory and the dates only for a sentence that IS such a question, with the application's own connection (never the model's).
      const { answerDates, readDates } = await import("@/lib/peopleEvents/datesLookup");
      const { rowsOf } = await import("dsp-shared/queryRows");
      const { getDb } = await import("@/lib/db");
      const { isSuperAdmin } = await import("@/lib/superAdmin");
      const { searchEmployeesById, searchEmployeesByName } = await import("@/lib/search/employeeSearch");
      return answerDates(qq, ticket, {
        isHod: (t) => !!t && isSuperAdmin(t),
        findByName: async (name) => searchEmployeesByName(await getDb(), name),
        findByTicket: async (t) => searchEmployeesById(await getDb(), { kind: "ticket", value: t }),
        datesOf: async (tickets) => readDates(async (sql, params) => rowsOf(await (await getDb()).query(sql, params as never[])), tickets),
      });
    },
    cugPattern: async (qq, ticket) => {
      const { answerCugPattern, MAX_SHOWN } = await import("@/lib/contact/cugPattern");
      const { getDb } = await import("@/lib/db");
      return answerCugPattern(qq, ticket, {
        search: async (pq) => {
          const ds = await getDb();
          // every executive, with the last ten digits of the number on record (country code and spaces dropped); the digits are tested here and never leave this function
          const rows: Array<{ ticket_no: string; d: string }> = await ds.query(
            `SELECT er.ticket_no, right(regexp_replace(coalesce(u."contactNo", ''), '[^0-9]', '', 'g'), 10) AS d
               FROM public.employee_roster er LEFT JOIN public."user" u ON u.id = er.user_id
              WHERE er.ticket_no ~ '^4[0-9]{5}$'
              ORDER BY er.global_seniority_rank NULLS LAST, er.ticket_no`,
          );
          const withNumber = rows.filter((r) => r.d !== "");
          const matching = withNumber.filter((r) => r.d.startsWith(pq.digits) !== pq.negate);
          const client = { query: async (text: string, params?: any[]) => ({ rows: await ds.query(text, params) }) };
          const people = await peopleFor(client, matching.slice(0, MAX_SHOWN).map((r) => String(r.ticket_no).trim()));
          return { withNumber: withNumber.length, matching: matching.length, withoutNumber: rows.length - withNumber.length, people };
        },
      });
    },
    pax: async (qq) => {
      // The PAX directory (a department's number) or an executive's CUG number, decided by the subject (step 63b, src/lib/pax/route.ts); it reads with the application's OWN connection, never the model's.
      const { answerPaxRoute } = await import("@/lib/pax/route");
      return answerPaxRoute(qq);
    },
    hospital: async (qq) => {
      const { answerHospital } = await import("@/lib/hospital/engine");
      const { holidaysOn } = await import("@/lib/hospital/holidaysOn");
      const { DateTime } = await import("luxon");
      const r = await answerHospital(qq, { now: DateTime.now().setZone("Asia/Kolkata"), holidaysOn });
      if (!r) return null;
      if (r.ask) return { kind: "clarify", answer: r.summary, ask: r.ask, ...(r.card.status ? { hospital: r.card } : {}) };
      return { kind: "count", answer: r.summary, hospital: r.card };
    },
    holiday: async (qq) => {
      const { parseHolidayIntent } = await import("@/lib/holidays/parser");
      const { DateTime } = await import("luxon");
      const asked = holidayLine(qq); // a bare date ("1st may") is asked as "is 1st may a holiday"
      const intent = await parseHolidayIntent(asked, DateTime.now());
      if (!intent) return null;
      const { answerAnalytics } = await import("@/lib/employees/analytics");
      return answerAnalytics(asked);
    },
    legacy: async (qq) => {
      const { answerEmployeeQuery } = await import("@/lib/employees/queryOrchestrator");
      // A department the question names but nobody can find must not become "everybody" (step 44d).
      return withoutBlindScope(qq, await answerEmployeeQuery(qq));
    },
  }, retry);
}
