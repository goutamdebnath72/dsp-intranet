// src/lib/live/ago.ts
//
// How long ago a story was reported, in words, for every list of story cards (the news tabs and the sports list). Pure.
import { DateTime } from "luxon";

/** Gives "12 min ago", "3 h ago", "yesterday"; "" for a story without a time. */
export function ago(iso: string, now: DateTime = DateTime.now()): string {
  if (!iso) return "";
  const d = DateTime.fromISO(iso);
  if (!d.isValid) return "";
  const mins = Math.max(0, Math.round(now.diff(d, "minutes").minutes));
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  const h = Math.round(mins / 60);
  if (h < 24) return `${h} h ago`;
  return h < 48 ? "yesterday" : `${Math.round(h / 24)} days ago`;
}
