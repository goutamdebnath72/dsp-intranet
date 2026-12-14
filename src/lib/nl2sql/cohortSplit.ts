// src/lib/nl2sql/cohortSplit.ts
//
// ONE SINGLE ROW THAT COUNTS THE EXECUTIVES AND THE NON-EXECUTIVES ("how many employees, how many officers and workers").
// The model names the columns as it likes: "executives" and "non_executives" one time, "officers" and "workers" the next, "Total Employees" or "total".
// The headline ("6,374 people found: 1,139 executives and 5,235 non-executives.") must not depend on those names, or the same question gives two different looks.
// Rule: the two cohort columns are found by the word the question uses for the cohort (the same words as vocabulary.ts: executive / exec / officer, and non-exec / non-officer / worker / staff).
// Pure; checked by cohortSplit.selftest.ts.

import { defaultLabel, type DisplayColumn, type ResolvedDisplay } from "./display";

export interface CohortSplit {
  total: number;
  executives: number;
  nonExecutives: number;
  /** The real column names, so the table can name them in the one fixed way. */
  keys?: { total: string | null; executives: string; nonExecutives: string };
}

const NON_EXEC_NAME = /non[\s_-]?(?:ex|off)|\bworkers?\b|\bstaff\b/i;
const EXEC_NAME = /\b(?:executives?|execs?|officers?)\b|^(?:executives?|execs?|officers?)(?=[\s_]|$)/i;
const TOTAL_NAME = /^(?:total|count|grand[\s_]?total)(?:[\s_]*(?:employees?|people|persons?|headcount|count))?$/i;

/** The split, when the row carries both cohort counts; otherwise null (the row is shown as an ordinary table). */
export function cohortSplit(columns: string[], row: Record<string, unknown>): CohortSplit | null {
  const nonCol = columns.find((c) => NON_EXEC_NAME.test(c));
  const exCol = columns.find((c) => c !== nonCol && !NON_EXEC_NAME.test(c) && EXEC_NAME.test(c));
  if (!exCol || !nonCol) return null;
  const executives = Number(row[exCol]);
  const nonExecutives = Number(row[nonCol]);
  if (!Number.isFinite(executives) || !Number.isFinite(nonExecutives) || executives < 0 || nonExecutives < 0) return null;
  const totalCol = columns.find((c) => TOTAL_NAME.test(c.trim()));
  const given = totalCol ? Number(row[totalCol]) : NaN;
  return {
    total: Number.isFinite(given) && given >= 0 ? given : executives + nonExecutives,
    executives,
    nonExecutives,
    keys: { total: totalCol ?? null, executives: exCol, nonExecutives: nonCol },
  };
}

/** "6,374 people found: 1,139 executives and 5,235 non-executives." (the same sentence as peopleHeadline gives for a list). */
export function cohortSplitHeadline(s: CohortSplit): string {
  const n = (v: number) => v.toLocaleString();
  return `${n(s.total)} ${s.total === 1 ? "person" : "people"} found: ${n(s.executives)} ${s.executives === 1 ? "executive" : "executives"} and ${n(s.nonExecutives)} non-executive${s.nonExecutives === 1 ? "" : "s"}.`;
}

/** The table under the headline: always the same title and the same three headings, whatever the model called the columns or its table. Any other column the query returned stays, after these. */
export function cohortSplitDisplay(columns: string[], kindOf: (key: string) => DisplayColumn["kind"], s: CohortSplit): ResolvedDisplay | null {
  if (!s.keys) return null;
  const named: DisplayColumn[] = [
    ...(s.keys.total ? [{ key: s.keys.total, label: "Total Employees", kind: kindOf(s.keys.total) }] : []),
    { key: s.keys.executives, label: "Executives", kind: kindOf(s.keys.executives) },
    { key: s.keys.nonExecutives, label: "Non-Executives", kind: kindOf(s.keys.nonExecutives) },
  ];
  const used = new Set(named.map((c) => c.key));
  const rest = columns.filter((c) => !used.has(c)).map((c) => ({ key: c, label: defaultLabel(c), kind: kindOf(c) }));
  return { view: "table", title: "Employees: Executives and Non-Executives", columns: [...named, ...rest], bar: null };
}
