// src/lib/search/signInNeeded.ts
//
// THE ONE RULE FOR EVERY ANSWER THAT NEEDS A SIGN-IN (executives only, the HOD of C&IT only, an authorised delegate only), written once so that all of them behave alike:
//   - a person who is NOT SIGNED IN gets the plain sentence that says who the answer is for, and the answer carries `signInNeeded`: the bar draws a Sign in button under it (SignInNotice.tsx) and says the question is answered by itself after the sign-in;
//   - once he has signed in, the very same question is asked again by the search (the search address carries the sign-in: src/hooks/useOmniSearch.ts searchKey), so the answer, or the refusal, comes up without typing it again;
//   - a person who IS signed in and may not have the answer gets the sentence with NO button (a button would lead nowhere).
// Pure; used by the server-side answerers (the CUG digits, the dates, the PAX / employee / holiday / circular / announcement / access-log managers) and read by the bar.
// The same rule also covers the LOOKUP OF A PERSON BY A NUMBER that tells whose it is (a CUG / mobile number, the last four digits of one, a SAIL P.No.): the employee search route answers a visitor with `numberLookupSignIn(kind)` (the sentence and the mark) instead of an empty list, and the bar draws the same Sign in notice (src/lib/search/lookupReply.ts reads that reply, OmnibarModal draws it, and searches again when the sign-in completes). And the "Show more" of a long list (`SHOW_MORE_SIGN_IN`).
import type { AnalyticsPayload } from "@/lib/employees/analytics";

/** An executive's ticket number: six digits, the first one 4. (The one definition: the PAX code re-exports it.) */
export const isExecutiveTicket = (t: string | null | undefined): boolean => /^4\d{5}$/.test(String(t ?? "").trim());

/** What the notice says under the sentence: said once, so every restricted answer uses the same words. */
export const SIGN_IN_NOTE = "Sign in with your ticket number: this question is answered by itself as soon as you are signed in, so you need not type it again.";
export const SIGN_IN_BUTTON = "Sign in";

/** Marks an answer as one that a visitor who is not signed in gets instead of the real answer: the bar adds the Sign in button and the promise to answer by itself. The answer's own card or sentence stays as it was. */
export function needsSignIn<T extends AnalyticsPayload>(answer: T): T {
  return { ...answer, signInNeeded: true };
}

/** A plain one-sentence answer for a visitor who is not signed in, with the Sign in button. */
export const signInAnswer = (text: string): AnalyticsPayload => needsSignIn({ kind: "clarify", answer: text });

/** Does the bar draw the Sign in notice for this answer? Only for a visitor who is not signed in (never while the session is still being checked: the answer may be about to be replaced), and not when the answer draws a sign-in button of its own (the management card). */
export function showsSignInNotice(a: { signInNeeded?: boolean; managementGate?: unknown } | null | undefined, authStatus: string): boolean {
  return !!a?.signInNeeded && !a.managementGate && authStatus === "unauthenticated";
}

// ---------------------------------------------------------------- finding a person BY A NUMBER (needs a sign-in)

/** The kinds of lookup (src/lib/search/employeeSearch.ts detectShape) that say whose a number is: a visitor may not do them. A six-digit ticket number is not among them (it only brings up a card with its contacts masked). */
export const LOOKUP_KINDS_NEEDING_SIGN_IN = ["sailpno", "mobile", "cug4"] as const;
export type SignInLookupKind = (typeof LOOKUP_KINDS_NEEDING_SIGN_IN)[number];

export const lookupNeedsSignIn = (kind: string | null | undefined): kind is SignInLookupKind => (LOOKUP_KINDS_NEEDING_SIGN_IN as readonly string[]).includes(String(kind));

/** What a visitor is told, said once. A SAIL P.No. is also a first password, a CUG number tells whose it is: the reasons differ, the rule does not. */
export const NUMBER_LOOKUP_SENTENCES: Record<SignInLookupKind, string> = {
  mobile: "Finding a person by a CUG mobile number is for signed-in users only.",
  cug4: "Finding a person by the last four digits of a CUG mobile number is for signed-in users only.",
  sailpno: "Finding a person by a SAIL P.No. is for signed-in users only.",
};

/** The reply the employee search route gives a visitor for such a lookup: no people, the sentence, and the mark (the bar then draws the Sign in button). */
export function numberLookupSignIn(kind: SignInLookupKind): { results: never[]; signInNeeded: true; answer: string } {
  return { results: [], signInNeeded: true, answer: NUMBER_LOOKUP_SENTENCES[kind] };
}

/** "Show more" on a long list, for a visitor who is not signed in (the rest of a list is for signed-in users only). */
export const SHOW_MORE_SIGN_IN = "The rest of this list is for signed-in users only.";
export const SHOW_MORE_NOTE = "Sign in with your ticket number: the next rows load by themselves as soon as you are signed in.";
