// src/components/SignInNotice.tsx
//
// THE SIGN IN BUTTON UNDER AN ANSWER THAT NEEDS A LOGIN (the one look for all of them; the rule is src/lib/search/signInNeeded.ts): the button opens the sign-in window, and the line says that the question is answered by itself after the login.
// It is drawn for every answer marked `signInNeeded` to a visitor who is not signed in: the CUG digits, the dates, the managers (PAX, employee, holiday, circular, announcement, access log).
"use client";

import { LockKeyhole } from "lucide-react";
import { SIGN_IN_BUTTON, SIGN_IN_NOTE } from "@/lib/search/signInNeeded";

/** `note` is what is said beside the button; the default is the search bar's ("this question is answered by itself"). */
export function SignInNotice({ onSignIn, note = SIGN_IN_NOTE }: { onSignIn: () => void; note?: string }) {
  return (
    <div data-sign-in-notice className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-sky-200 bg-sky-50/70 px-3 py-2.5">
      <button
        type="button"
        onClick={onSignIn}
        data-sign-in-button
        className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-sky-600 via-blue-600 to-indigo-600 px-4 py-1.5 text-sm font-bold text-white shadow-md shadow-blue-500/30 transition hover:brightness-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
      >
        <LockKeyhole size={14} aria-hidden="true" /> {SIGN_IN_BUTTON}
      </button>
      <p className="min-w-0 flex-1 text-xs leading-snug text-slate-600">{note}</p>
    </div>
  );
}
