// src/lib/pax/matcher.ts
//
// THE PAX DIRECTORY SEARCH: reading the question and matching it against the rows (step 63a). I keep it PURE: no database, no model, no clock, so every rule here is tested offline.
// PAX = the land-line phone that works only inside DSP work areas (5 digits). The numbers are kept by the Telecom department in the table `public.pax_directory` (sql/12).
//
// What a person can ask (all answered from the table, never from a model):
//   - a NAME to a number:   "pax number of fire service", "fire service pax", "pax c&it", "pax of civil a zone", a misspelling ("pax fire servise")
//   - a NUMBER to a name:   "who has 42046", "42046" (only if it really is in the directory), "pax 42046", "pax 420" (all numbers that start so)
//   - a LIST or a COUNT:    "pax", "pax directory", "list all pax numbers", "how many pax numbers", "pax numbers outside plant", "township pax numbers"
//   - a FAULT:              "pax not working", "pax complaint" (the Telecom complaint numbers)
//   - an AREA:              "in plant" / "township" / "outside plant" narrows any of the above
//
// ALIASES (my rule, 31 Oct 2026): "pax number", "phone number" and "contact number" are ONE keyword. The SUBJECT decides what the number is: a department, a place or any other non-human entity
// gives its PAX number (this file and answer.ts); a person who is an executive (ticket 4xxxxx) gives his or her CUG mobile number (people.ts, route.ts). The plan only reads the words; the route decides.
//
// WHEN THE ROUTE TAKES A QUESTION (a wrong confident answer is worse than no answer, so I am careful):
//   STRONG cue = the word "pax": always ours (a found answer, or an honest "not found").
//   WEAK cue   = phone, telephone, contact, extension, extn, intercom, landline: ours ONLY when the subject is found (a directory entry, or an executive); never when the question is about a doctor,
//                the hospital OPD, a mobile number, a fault or a circular, and never when nothing is found (the other routes then answer as before).
//   NO cue     = ONE bare 5-digit number (with only words like "who has") is ours ONLY when that number is in the directory; otherwise the question goes on untouched.
//   I never take a number of six or more digits (a ticket, a mobile) or a word about circulars (notice, policy, tariff ...).

// The word rules (normalise, joined short pieces, spelling slips, prefixes) live ONCE, in dsp-shared/paxMatch: IMS's Raise form reads the same directory with the same rules. They are re-exported here so every import of this file stays as it was.
import { editDistance, matchToken, normalizePax, rowTokens, type TokenHit } from "dsp-shared/paxMatch";
export { editDistance, matchToken, normalizePax, rowTokens };
export type { TokenHit };

export type PaxArea = "plant" | "outside" | "unclassified";

export interface PaxRow {
  /** Keeps the name exactly as printed in Telecom's list ("Civil (A - Zone)"). */
  label: string;
  /** I split the label into the department part and the location part (the location is empty when the list does not say). I use these for matching only. */
  deptName: string;
  location: string;
  number: string;
  note: string;
  area: PaxArea;
  /** The row's id in the table: it is known when the row was read from the database, and the panel needs it to modify or delete the row. */
  id?: number;
  /** True for a line made or changed in the panel: its department and location are exactly what the HOD typed (deptName, location), and I never guess them from the printed name. */
  curated?: boolean;
}

export type PaxPlan =
  | { kind: "number"; claim: "always" | "ifFound"; numbers: string[]; area: PaxArea | null; count: boolean }
  /** `optional`: words that narrow the match when they can (a trailing "in" = the IN of "Main Gate (IN)"); I drop them when no name has them. */
  | { kind: "name"; claim: "always" | "ifFound"; tokens: string[]; optional: string[]; area: PaxArea | null; count: boolean; fault: boolean }
  /** "contact number of 498301": the subject is a person, given by ticket. I answer it only for an executive (people.ts). */
  | { kind: "person"; claim: "ifFound"; ticket: string }
  | { kind: "list"; claim: "always"; area: PaxArea | null; count: boolean };

// ---- text ----------------------------------------------------------------------------------------

/** Filler words of a question, never part of a name. "a" is in this list too: it is also the zone in "Civil (A - Zone)", so I can never require it. */
const QUERY_STOP = new Set([
  "a", "an", "the", "of", "for", "to", "at", "in", "on", "is", "are", "was", "were", "be", "s", "and", "or", "with", "from", "by", "under",
  "what", "whats", "which", "who", "whom", "whose", "where", "how", "many", "much", "when", "does", "do", "did", "has", "have", "having", "had", "can", "could", "will", "would", "should",
  "i", "me", "my", "you", "your", "us", "our", "we", "this", "that", "there", "here", "any", "some", "all", "every", "each", "also",
  "tell", "give", "show", "list", "find", "get", "need", "want", "please", "kindly", "know", "provide", "display", "search", "enlist", "name", "names",
  "number", "numbers", "no", "nos", "num", "nbr", "contact", "contacts", "dial", "call", "directory", "dsp", "sail", "dept", "depts", "department", "departments", "total", "count", "full", "complete", "entire",
  "belongs", "belong", "belonging", "owner", "using", "uses", "use", "assigned", "registered", "listed", "number's",
  "kiska", "kiski", "kiske", "kaun", "kya", "hai", "hain", "ka", "ki", "ke", "batao", "bataiye", "dijiye", "do",
  "pax", "p", "x", "extension", "extn", "ext", "intercom", "landline", "land", "line", "telephone", "phone", "tel",
]);

// ---- reading the question ------------------------------------------------------------------------

const STRONG_CUE = /\b(?:pax|p a x)\b/;
const WEAK_CUE = /\b(?:extension|extn|ext|intercom|landline|land line|telephone|phone|contact|contacts|tel)\b/;
/** I treat a question about a document, not the directory, as not mine ("pax billing notice", "tariff for ..."). */
const DOCUMENT_WORDS = /\b(?:circular|circulars|notice|notices|policy|policies|memo|rule|rules|tariff|bill|bills|billing|rate|rates|charges|allowance|amendment|guideline|guidelines|office order)\b/;
/** For a question about a person, a doctor or the hospital OPD I leave the answer to the other routes, unless the word "pax" itself is there. */
const PEOPLE_WORDS = /\b(?:mobile|cell|email|e mail|mail|ticket|pno|opd|hospital|employee|employees|staff|officer|officers|executive|executives)\b/;
const OUT_AREA = /\b(?:township|outside (?:the )?plant|out side plant|out of (?:the )?plant|outside area|outer plant)\b/;
const IN_AREA = /\b(?:(?:in|inside|within) (?:the )?plant|plant area|in plant|plant side)\b/;
/** I read a fault as a question about the complaint desk ("PAX Complain" in the list). */
const FAULT = /\b(?:complain|complaint|complaints|complained|fault|faults|faulty|not working|out of order|no tone|no dial tone|dead|repair|repairs|problem|problems|defective|trouble|disturbance|breakdown|not ringing|not responding)\b/;
const DEPARTMENT_WORDS = /\b(?:departments?|depts?)\b/;
const LIST_WORDS = /\b(?:list|all|every|complete|entire|full|directory|everything|whole)\b/;
const COUNT_WORDS = /\b(?:how many|count|total)\b/;

/** These words only introduce a ticket number. */
const TICKET_WORDS = new Set(["ticket", "tkt", "emp", "employee", "id", "sailpno"]);

const digitRuns = (s: string): string[] => s.match(/\d+/g) ?? [];

/** I close up the digit groups of the text when they make a 5-digit number ("42 046", "42-046" read as 42046); I do this only when "pax" itself is in the question. */
function closeUpNumbers(norm: string): string {
  return norm.replace(/\b(\d{2,3}) (\d{2,3})\b/g, (m, a, b) => (a.length + b.length === 5 ? a + b : m));
}

export function planPaxQuery(typed: string): PaxPlan | null {
  const raw = String(typed ?? "");
  let norm = normalizePax(raw);
  if (!norm) return null;
  const strong = STRONG_CUE.test(norm);
  if (strong) norm = closeUpNumbers(norm);
  const weak = !strong && WEAK_CUE.test(norm);
  const wordCount = norm.split(" ").length;

  // A ticket, a mobile number or any long number is somebody else's question, so I leave it alone
  const runs = digitRuns(norm);
  if (runs.some((r) => r.length >= 6)) {
    // "contact number of 498301" / "phone of ticket 498301": the subject is a person, by ticket. I take it for one six-digit ticket and nothing else but ticket words.
    const six = runs.filter((r) => r.length === 6);
    const others = norm.split(" ").filter((t) => t && !QUERY_STOP.has(t) && !/^\d+$/.test(t) && !TICKET_WORDS.has(t));
    if ((strong || weak) && six.length === 1 && runs.length === 1 && others.length === 0 && !DOCUMENT_WORDS.test(norm)) return { kind: "person", claim: "ifFound", ticket: six[0] };
    return null;
  }
  if (DOCUMENT_WORDS.test(norm)) return null;
  if (!strong && wordCount > 8) return null;

  // I let the area narrow the question
  let area: PaxArea | null = null;
  let rest = norm;
  const out = OUT_AREA.test(rest);
  if (out) rest = rest.replace(OUT_AREA, " ");
  const inn = IN_AREA.test(rest);
  if (inn) rest = rest.replace(IN_AREA, " ");
  if (out && !inn) area = "outside";
  else if (inn && !out) area = "plant";

  const faultAsked = FAULT.test(rest);
  const count = COUNT_WORDS.test(norm);
  const numbers = runs.filter((r) => r.length >= 3 && r.length <= 5);

  // In a fault question the fault words are not part of a name ("pax not working in civil" = civil); they only say "the complaint desk"
  const forName = faultAsked ? rest.replace(new RegExp(FAULT.source, "g"), " ") : rest;
  // A group of 3 to 5 digits is a number (handled apart); one or two digits are part of a name ("Gate 5")
  const content = forName.split(" ").filter((t) => t && !QUERY_STOP.has(t) && !/^\d{3,}$/.test(t));
  // I read the bare word "plant" with nothing else as a request for the area, not for a name ("pax plant")
  let tokens = content;
  // I keep a single letter beside "zone" as the zone ("civil a zone" = Civil (A - Zone)), whereas a lone "a" is only filler ("give me a pax number")
  for (const m of rest.matchAll(/\b([a-z]) zone\b|\bzone ([a-z])\b/g)) {
    const letter = m[1] ?? m[2];
    if (!tokens.includes(letter)) tokens = [...tokens, letter];
  }
  if (tokens.length === 1 && tokens[0] === "plant" && area === null) { area = "plant"; tokens = []; }

  // A trailing "in" after a name is the IN of "Main Gate (IN)", not filler: I use it to narrow the match when some name has it
  const optional = tokens.length > 0 && /(^| )in$/.test(rest.trim()) ? ["in"] : [];

  if (strong) {
    if (numbers.length > 0) return { kind: "number", claim: "always", numbers: Array.from(new Set(numbers)), area, count: false };
    if (faultAsked) return { kind: "name", claim: "always", tokens, optional: [], area, count, fault: true };
    if (tokens.length === 0) return { kind: "list", claim: "always", area, count };
    return { kind: "name", claim: "always", tokens, optional, area, count, fault: false };
  }

  if (weak) {
    if (PEOPLE_WORDS.test(norm)) return null;
    if (numbers.some((n) => n.length === 5) && tokens.length === 0) {
      return { kind: "number", claim: "always", numbers: numbers.filter((n) => n.length === 5), area, count: false };
    }
    if (numbers.length > 0) return null;
    if (faultAsked) return null; // I do not take "my phone is not working" as a PAX question without the word pax
    // "phone number of departments", "contact number of all departments": the subject is a non-human one (the departments), so I give the same list as "pax number of departments" (my rule, 31 Oct 2026)
    if (tokens.length === 0) return DEPARTMENT_WORDS.test(norm) ? { kind: "list", claim: "always", area, count } : null; // I do not treat "phone" or "extension" alone as a PAX question without the word "pax"
    return { kind: "name", claim: "ifFound", tokens, optional, area, count: false, fault: false };
  }

  // No cue: I take one bare 5-digit number with nothing but filler words ("who has 42046", "42046")
  if (numbers.length === 1 && numbers[0].length === 5 && tokens.length === 0 && !PEOPLE_WORDS.test(norm) && wordCount <= 6) {
    return { kind: "number", claim: "ifFound", numbers, area: null, count: false };
  }
  return null;
}

// ---- matching ------------------------------------------------------------------------------------

export interface PaxMatch {
  rows: PaxRow[];
  /** Words of the question read through a spelling slip: [asked, read as]. I always say these to the person, never silently. */
  corrections: Array<[string, string]>;
  /** Filled when nothing matched: the names that share some of the words. */
  closest: string[];
  /** When nothing matched: the rows of the entries that share the MOST words (every one of them, up to 40: "all the SH"). I show them WITH their numbers as related entries, never as the exact answer. */
  closestRows: PaxRow[];
  /** The words of the question that those entries share. */
  closestShared: string[];
}

const byLabel = (a: PaxRow, b: PaxRow) => a.label.localeCompare(b.label, "en", { numeric: true, sensitivity: "base" }) || a.number.localeCompare(b.number);
const AREA_ORDER: Record<PaxArea, number> = { plant: 0, outside: 1, unclassified: 2 };
export const sortPaxRows = (rows: PaxRow[], areaFirst = false): PaxRow[] =>
  [...rows].sort((a, b) => (areaFirst ? AREA_ORDER[a.area] - AREA_ORDER[b.area] : 0) || byLabel(a, b));

/** I count every row once: the same name and number twice is one row. */
export function uniqueRows(rows: PaxRow[]): PaxRow[] {
  const seen = new Set<string>();
  return rows.filter((r) => {
    const k = `${r.label.toLowerCase()}|${r.number}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

export function matchByNumber(rows: PaxRow[], numbers: string[]): PaxRow[] {
  const out: PaxRow[] = [];
  for (const n of numbers) for (const r of rows) if (n.length === 5 ? r.number === n : r.number.startsWith(n)) out.push(r);
  return uniqueRows(out);
}

/** Match by name; I use the optional words to narrow the result when some name holds them all, and drop them otherwise. */
export function matchByName(rows: PaxRow[], tokens: string[], exactOnly: boolean, optional: string[] = []): PaxMatch {
  if (optional.length > 0) {
    const narrowed = matchByNameCore(rows, [...tokens, ...optional], exactOnly);
    if (narrowed.rows.length > 0) return narrowed;
  }
  return matchByNameCore(rows, tokens, exactOnly);
}

function matchByNameCore(rows: PaxRow[], tokens: string[], exactOnly: boolean): PaxMatch {
  type Scored = { row: PaxRow; kinds: TokenHit[] | null; matched: number };
  const scored: Scored[] = rows.map((row) => {
    const set = rowTokens(row);
    const hits: TokenHit[] = [];
    let matched = 0;
    for (const t of tokens) {
      const h = matchToken(t, set);
      if (h) { hits.push(h); matched++; }
    }
    return { row, kinds: matched === tokens.length ? hits : null, matched };
  });
  const full = scored.filter((s) => s.kinds);
  const clean = full.filter((s) => s.kinds!.every((k) => k.kind !== "fuzzy"));
  const chosen = clean.length > 0 ? clean : exactOnly ? [] : full;
  const corrections: Array<[string, string]> = [];
  if (chosen.length > 0 && chosen === full && clean.length === 0) {
    tokens.forEach((t, i) => {
      const k = chosen[0].kinds![i];
      if (k.kind === "fuzzy" && !corrections.some((c) => c[0] === t)) corrections.push([t, k.hit]);
    });
  }
  const rowsOut = uniqueRows(sortPaxRows(chosen.map((s) => s.row)));
  let closest: string[] = [];
  let closestRows: PaxRow[] = [];
  let closestShared: string[] = [];
  if (rowsOut.length === 0) {
    // Names that share at least one word (or nearly): I show them as "closest", never as the answer
    const near = scored
      .map((s) => {
        const set = rowTokens(s.row);
        const loose = tokens.filter((t) => matchToken(t, set)).length; // I keep the same strictness as a real match: "water" is not near "gate"
        return { label: s.row.label, loose };
      })
      .filter((s) => s.loose > 0)
      .sort((a, b) => b.loose - a.loose || a.label.localeCompare(b.label));
    closest = Array.from(new Set(near.map((n) => n.label))).slice(0, 4);
    // Related entries: I take every entry that shares the most words (the sub-departments of "central store" are all the "Store House - SH # nn" lines)
    if (near.length > 0) {
      const best = near[0].loose;
      const labels = new Set(near.filter((n) => n.loose === best).map((n) => n.label));
      closestRows = uniqueRows(sortPaxRows(rows.filter((r) => labels.has(r.label)))).slice(0, 40);
      closestShared = tokens.filter((t) => closestRows.some((r) => matchToken(t, rowTokens(r))));
    }
  }
  return { rows: rowsOut, corrections, closest, closestRows, closestShared };
}

export const filterByArea = (rows: PaxRow[], area: PaxArea | null): PaxRow[] => (area ? rows.filter((r) => r.area === area) : rows);
