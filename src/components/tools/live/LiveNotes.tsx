// src/components/tools/live/LiveNotes.tsx
//
// THE LINES UNDER A LIST OF STORY CARDS that are the same for the news and the sports: which feeds did not answer, and what the card promises about its pictures. One text, one place, so the two cards say the same thing in the same words.
import React from "react";

/** "Not answering just now: A, B." — nothing when every feed answered. */
export function NotAnswering({ failed }: { failed: string[] }) {
  return failed.length > 0 ? <p className="mt-2 text-xs text-amber-700">Not answering just now: {failed.join(", ")}.</p> : null;
}

/** What a card promises about its picture: shown, where it comes from, and when the story is left out (src/lib/live/pictureRules.ts and pictureFill.ts). */
export function PictureNote() {
  return (
    <p className="mt-1 text-xs leading-snug text-slate-500"><span className="font-bold text-slate-700">Only stories with a picture, free to read.</span> Each card shows the picture its paper gives the story (a small copy, made by this intranet and kept for a day). When a paper gives none, or does not let its page be read, I look for the same headline in Bing News and take its picture only if the headline is the same; if there is no picture after that, the story is left out, whatever it is. So is a story that its paper marks as needing a subscription (The Hindu, for one, marks its stories so). Where a paper says nothing about a subscription I take the story as free, and where I could not read a paper&apos;s page I could not check it.</p>
  );
}
