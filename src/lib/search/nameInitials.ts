// src/lib/search/nameInitials.ts
//
// INITIALS IN A TYPED NAME (my rule, 2026-12-23). "P K Das" means: first name starts with P, second name starts with K, surname Das. The database's phonetic name match drops every word shorter than two letters, so "p k das" used to be searched as plain "das" and brought every Das in the plant.
// This file reads the typed name into its words and builds the position rule for the initials: the first word is the first name, the next ones follow one after the other, the last word is the surname (a longer name may have more middle words just before the surname). The full words of the query still go through the phonetic match, so a spelling that only sounds alike keeps working. Pure: no database, no screen.

export interface NameWords {
  /** every typed word in order; an initial is one letter */
  words: { text: string; initial: boolean }[];
  /** the full words only, joined, for the phonetic match ("p k das" -> "das"); empty when everything typed is an initial */
  fullWords: string;
  /** a Postgres/JS regular expression (case-insensitive) every stored name must also fit, or null when no initial was typed */
  positionRule: string | null;
}

/** "P.K. Das", "P. K. Das", "p k das" and "PK Das" are read alike except "PK", which is a word of two letters and stays one. */
export function readTypedName(raw: string): NameWords {
  const spaced = String(raw ?? "").replace(/([A-Za-z])\./g, "$1 ").replace(/\s+/g, " ").trim();
  const words = spaced.split(" ").filter(Boolean).map((text) => ({ text, initial: /^[A-Za-z]$/.test(text) }));
  const fullWords = words.filter((w) => !w.initial).map((w) => w.text).join(" ");
  if (words.length < 2 || !words.some((w) => w.initial)) return { words, fullWords, positionRule: null };
  const one = (w: { text: string; initial: boolean }) => (w.initial ? `${w.text.toUpperCase()}\\S*` : "\\S+");
  const last = words[words.length - 1];
  const front = words.slice(0, -1).map(one).join("\\s+");
  return { words, fullWords, positionRule: `^\\s*${front}\\s+(?:\\S+\\s+)*${one(last)}\\s*$` };
}
