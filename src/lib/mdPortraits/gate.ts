// src/lib/mdPortraits/gate.ts
//
// WHO MAY OPEN THE TAB "HEADS OF DSP": the portraits are shown to signed-in people only (the route /api/md-portrait/<id> answers 401 to anybody else), so the tab says so BEFORE it opens and offers the Sign in button; once the reader is
// signed in the tab appears by itself with every portrait loaded. Pure, so that it is tested without a browser (gate.selftest.ts). The button and its note are the app's one SignInNotice.

/** What the tab shows: "checking" while the session is still being verified (never a flash of the notice for somebody who is signed in), "signin" for a visitor, "open" for a signed-in reader. */
export type HeadsGate = "checking" | "signin" | "open";

export const headsGate = (authStatus: string): HeadsGate => (authStatus === "authenticated" ? "open" : authStatus === "unauthenticated" ? "signin" : "checking");

export const HEADS_SIGN_IN_TITLE = "Sign in to see the heads of DSP";
export const HEADS_SIGN_IN_TEXT = "The portraits of the plant's heads are a record of DSP and are shown to signed-in employees only.";
export const HEADS_SIGN_IN_NOTE = "Please sign in to see this tab.";
