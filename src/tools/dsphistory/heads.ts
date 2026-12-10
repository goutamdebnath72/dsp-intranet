// src/tools/dsphistory/heads.ts
//
// THE HEADS OF THE DURGAPUR STEEL PLANT, strictly in the order they took charge: one entry for each framed portrait that hangs in the Managing Director's conference room (the plant's own record of every head and the
// dates he served), photographed, cleaned and kept in the database (table public.md_portrait, sql/33; src/lib/mdPortraits/). The card draws them in a vertical oval with the tenure beside it (DspHistoryCard.tsx, HeadsTab).
// Pure data and small pure helpers: no React, no database.
//
// How to read an entry:
//   id      the key of the portrait in the database; the picture is served at /api/md-portrait/<id> to signed-in people only.
//   name    as the plant writes it (initials without full stops, like the rest of the card); where the frame cut a letter off in the photograph, the name is completed from the sources the card already used (marked in `note`).
//   from/to the first and the last day in the chair (ISO dates); `to` is null for the head now in charge.
//   aka     another spelling that SAIL's own book prints, shown small under the name.
//   note    a word on the entry only where the frame's own text could not be read whole in the photograph.
// A person who held the post twice (Anirban Dasgupta) has two entries, one for each term; the second is marked "again" by `again()`.
// Order is NOT by hand: `HEADS` below sorts by `from`, and the number of a head is his place in that order (`numberOf`).

import { DateTime } from "luxon";

export interface MdHead {
  id: string;
  name: string;
  from: string;
  to: string | null;
  aka?: string;
  note?: string;
}

const LIST: readonly MdHead[] = [
  { id: "sen", name: "K K Sen", from: "1956-08-14", to: "1960-11-08", note: "The frame's first initial is cut off in the photograph; SAIL's book names him K K Sen." },
  { id: "neogi", name: "P C Neogi", from: "1960-11-09", to: "1963-09-01", aka: "SAIL's book prints Niyogi" },
  { id: "bell", name: "D J Bell", from: "1963-09-02", to: "1965-03-31" },
  { id: "chatterjee", name: "R K Chatterjee", from: "1965-04-01", to: "1967-08-03" },
  { id: "banerjee", name: "A N Banerjee", from: "1967-08-04", to: "1967-12-06", note: "The last digit of the end year is cut off in the photograph; the next head took charge in March 1968, so it is 1967." },
  { id: "wadhera", name: "Major General B P Wadhera", from: "1968-03-28", to: "1971-08-01" },
  { id: "tulpule", name: "Bhagaram Tulpule", from: "1971-12-01", to: "1975-05-17" },
  { id: "paul", name: "P K Paul", from: "1975-05-21", to: "1979-04-30", note: "The frame's first initial is cut off in the photograph; the memoir the card cites names him P K Paul." },
  { id: "mitra", name: "N K Mitra", from: "1979-05-01", to: "1981-08-05" },
  { id: "mukherjee", name: "D Mukherjee", from: "1981-08-06", to: "1991-06-30", note: "The last digit of the end year is cut off in the photograph; the next head took charge on July 9, 1991, so it is 1991." },
  { id: "bhatia", name: "P Bhatia", from: "1991-07-09", to: "1992-12-31" },
  { id: "agrawal", name: "Dr K C Agrawal", from: "1992-12-31", to: "1993-06-15", note: "The last digit of the end year is cut off in the photograph; the next head took charge on June 15, 1993, so it is 1993." },
  { id: "sharma", name: "Y P Sharma", from: "1993-06-15", to: "1995-12-31" },
  { id: "sbsingh", name: "Shyam Bahadur Singh", from: "1996-02-09", to: "2001-03-31" },
  { id: "pandey", name: "S Pandey", from: "2001-03-31", to: "2001-05-21" },
  { id: "bhattacharyya", name: "Dr Subir Kumar Bhattacharyya", from: "2001-05-21", to: "2005-12-31" },
  { id: "roongta", name: "S K Roongta", from: "2006-01-01", to: "2006-06-05" },
  { id: "shyamsundar", name: "V Shyamsundar", from: "2006-06-05", to: "2009-10-31" },
  { id: "bajaj", name: "Punkaj Kumar Bajaj", from: "2009-11-01", to: "2012-04-30" },
  { id: "pksingh", name: "Prakash Kumar Singh", from: "2012-05-01", to: "2015-12-10" },
  { id: "somdevdas", name: "Somdev Das", from: "2015-12-11", to: "2016-03-23" },
  { id: "rath", name: "Arun Kumar Rath", from: "2016-03-24", to: "2018-10-10" },
  { id: "dasgupta1", name: "Anirban Dasgupta", from: "2018-10-11", to: "2019-05-31" },
  { id: "kamlakar", name: "A V Kamlakar", from: "2019-06-01", to: "2022-01-31" },
  { id: "prakash", name: "Amarendu Prakash", from: "2022-02-01", to: "2022-04-18" },
  { id: "bpsingh", name: "Brijendra Pratap Singh", from: "2022-04-19", to: "2025-01-07" },
  { id: "dasgupta2", name: "Anirban Dasgupta", from: "2025-01-08", to: "2025-04-07" },
  { id: "verma", name: "Alok Verma", from: "2025-04-08", to: "2025-07-14" },
  { id: "mishra", name: "Surajit Mishra", from: "2025-07-15", to: null, note: "Not on the conference-room wall: the head now in charge, from SAIL's annual report; his portrait is SAIL's own (Board & Organisation page)." },
];

/** The heads in the order they took charge. The sort is stable, so two on one day keep the order they were typed in. */
export const orderedHeads = (list: readonly MdHead[]): MdHead[] => list.map((h, i) => ({ h, i })).sort((a, b) => (a.h.from < b.h.from ? -1 : a.h.from > b.h.from ? 1 : a.i - b.i)).map((x) => x.h);
export const HEADS: readonly MdHead[] = orderedHeads(LIST);
/** The number a head carries on the card: his place in the order, from 1 (never typed by hand). */
export const numberOf = (list: readonly MdHead[], id: string): number => list.findIndex((h) => h.id === id) + 1;
/** True for the second and later term of a person who held the post more than once. */
export const again = (list: readonly MdHead[], id: string): boolean => { const i = list.findIndex((h) => h.id === id); return i > 0 && list.slice(0, i).some((h) => h.name === list[i].name); };

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const parts = (iso: string): [number, number, number] => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso); if (!m) throw new Error(`not an ISO date: ${iso}`); return [Number(m[1]), Number(m[2]), Number(m[3])]; };
/** A day as the card writes every date: month first, "August 14, 1956". */
export function dayText(iso: string): string { const [y, m, d] = parts(iso); return `${MONTHS[m - 1]} ${d}, ${y}`; }
/** The tenure in one line for a caption or a screen reader: "August 14, 1956 to November 8, 1960", or "July 15, 2025 to now". */
export const tenureText = (h: MdHead): string => `${dayText(h.from)} to ${h.to ? dayText(h.to) : "now"}`;
/** How long the post was held, in words: "4 years 3 months", "5 months", "51 days". Counted from the first day to the last day inclusive; null for the head still in charge. */
export function lengthOf(h: MdHead): string | null {
  if (!h.to) return null;
  const [y1, m1, d1] = parts(h.from), [y2, m2, d2] = parts(h.to);
  const last = DateTime.utc(y2, m2, d2);
  const days = Math.round(last.diff(DateTime.utc(y1, m1, d1), "days").days) + 1;
  if (days < 61) return `${days} day${days === 1 ? "" : "s"}`;
  // whole months from the first day up to the day after the last (so 1 May to 30 April is exactly 12 months)
  const end = last.plus({ days: 1 });
  let months = (end.year - y1) * 12 + (end.month - m1);
  if (end.day < d1) months -= 1;
  const years = Math.floor(months / 12), rest = months % 12;
  const y = years ? `${years} year${years === 1 ? "" : "s"}` : "";
  const m = rest ? `${rest} month${rest === 1 ? "" : "s"}` : "";
  return [y, m].filter(Boolean).join(" ") || `${days} days`;
}
/** The colour family of an entry's ring, by the decade he took charge: the same for every head of a decade, so the list reads as a timeline. */
export const decadeOf = (h: MdHead): number => Math.floor(Number(h.from.slice(0, 4)) / 10) * 10;
/** The letters shown in the oval where the portrait cannot be shown (not signed in, or not yet in the database). "Major General B P Wadhera" gives BW, "K K Sen" gives KS. */
export const initialsOf = (name: string): string => {
  const words = name.split(/\s+/).filter((w) => /^[A-Z]/.test(w) && !/^(Major|General|Shri|Dr|Smt|Mr)$/.test(w));
  return words.length === 0 ? "" : words.length === 1 ? words[0][0] : words[0][0] + words[words.length - 1][0];
};
/** Where the portrait is served from. */
export const portraitSrc = (id: string): string => `/api/md-portrait/${encodeURIComponent(id)}`;
