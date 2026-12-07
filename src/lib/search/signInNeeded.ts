// src/lib/search/signInNeeded.ts
//
// THE ONE RULE FOR EVERY ANSWER THAT NEEDS A LOGIN (executives only, the HOD of C&IT only, an authorised delegate only), written once so that all of them behave alike:
//   - a person who is NOT SIGNED IN gets the plain sentence that says who the answer is for, and the answer carries `signInNeeded`: the bar draws a Sign in button under it (SignInNotice.tsx) and says the question is answered by itself after the login;
//   - once he has signed in, the very same question is asked again by the search (the search address carries the login: src/hooks/useOmniSearch.ts searchKey), so the answer, or the refusal, comes up without typing it again;
//   - a person who IS signed in and may not have the answer gets the sentence with NO button (a button would lead nowhere).
// Pure; used by the server-side answerers (the CUG digits, the dates, the PAX / employee / holiday / circular / announcement / access-log managers) and read by the bar.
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
