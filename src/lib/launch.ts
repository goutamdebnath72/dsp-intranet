// src/lib/launch.ts
//
// A PAGE OPENED BY A LINK THAT CARRIES A QUESTION (IMS's "Open the PAX editor": /?ask=add pax 42046 for Stores at Main Gate&who=498301, written by dsp-shared/paxFix). The intranet is meant to be open once, and where the person is looking, so the NEW tab
// is the working copy: it asks the older tabs of the intranet (src/lib/tabLive.ts), takes over the sign-in of one that is signed in, and tells them to retire. settleArrival does that, once, and gives the question back to the top bar, which opens the search window.
// A question is asked ONCE PER TAB: the tab remembers the one it has taken (sessionStorage, which a tab opened by IMS's link, rel=noopener, does not inherit), and the question is removed from the address. Without that, the sign-in window's
// router.refresh() puts the question back into the address, and signing out (next-auth comes back to the address the page has) would load the page again as if the link had just been clicked.
// Client only: on the server there is no address to read, so nothing is asked.
import { INTRANET_WINDOW_NAME, PAX_LINK_NONCE_PARAM, PAX_LINK_PARAM, PAX_LINK_TICKET_PARAM, readAskedClick, readAskedQuestion, readAskedTicket } from "dsp-shared/paxFix";
import { clearRetired, rememberPending, relocate } from "@/lib/tabLive";
import { markTabSessionActive } from "@/lib/tabMarker";

const TAKEN_KEY = "is_launch_question_taken";

function takenBefore(): string | null {
  try { return sessionStorage.getItem(TAKEN_KEY); } catch { return null; }
}

function rememberTaken(question: string): void {
  try { sessionStorage.setItem(TAKEN_KEY, question); } catch { /* storage refused: the address is still cleaned */ }
}

function cleanAddress(): void {
  const url = new URL(window.location.href);
  url.searchParams.delete(PAX_LINK_PARAM);
  url.searchParams.delete(PAX_LINK_TICKET_PARAM);
  url.searchParams.delete(PAX_LINK_NONCE_PARAM);
  window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
}

const asked: string | null = typeof window === "undefined" ? null : readAskedQuestion(window.location.search);
const askedTicket: string | null = typeof window === "undefined" ? null : readAskedTicket(window.location.search);
// one click of the link = one asking: the click's mark is part of what the tab remembers, so a second click in a tab that is already open (IMS reuses it by name) asks again, and the same address coming back by itself does not
const clickKey: string = asked === null ? "" : `${asked}|${typeof window === "undefined" ? "" : readAskedClick(window.location.search)}`;
const arrived: string | null = asked !== null && clickKey === takenBefore() ? null : asked;
if (asked !== null && arrived === null) cleanAddress();

// The intranet gives its tab a name: IMS opens its link by this name, and the browser then reuses this tab (and brings it to the front) instead of opening another copy, when this tab is in the same group of tabs as IMS.
if (typeof window !== "undefined" && !window.name) window.name = INTRANET_WINDOW_NAME;

// THE TICKET OF THE PERSON WHO ASKED (IMS says who is signed in there): every sign-in window of this tab opens holding it, at the password, so that only the password is asked (my rule, 2026-12-22: it used to be given to the first window only, so a window opened a second time,
// by the "Sign in" button of the answer or after the page was loaded again, asked for the ID again). The tab keeps it (sessionStorage: a tab is one person's) until a sign-in succeeds or ten minutes have passed; "Back" in the window still lets another number be typed.
const TICKET_KEY = "is_launch_login_ticket";
const TICKET_MS = 10 * 60_000;
let loginTicket: string | null = null;
/** A ticket number to put in this tab's sign-in windows (this tab's own link, kept with the pending question). */
export function offerLoginTicket(ticket: string | null): void {
  if (!ticket) return;
  loginTicket = ticket;
  try { sessionStorage.setItem(TICKET_KEY, JSON.stringify({ ticket, at: Date.now() })); } catch { /* storage refused: the memory copy serves until the page is loaded again */ }
}
/** The ticket number the sign-in window should open with; null when this tab was not opened for anybody. */
export function loginTicketForThisTab(): string | null {
  if (loginTicket) return loginTicket;
  try {
    const v = JSON.parse(sessionStorage.getItem(TICKET_KEY) ?? "null") as { ticket?: unknown; at?: unknown } | null;
    if (v && typeof v.ticket === "string" && typeof v.at === "number" && Date.now() - v.at <= TICKET_MS) return v.ticket;
    sessionStorage.removeItem(TICKET_KEY);
  } catch { /* nothing kept */ }
  return null;
}
/** A sign-in has succeeded: the tab has its sign-in, so the ticket is not offered any more. */
export function forgetLoginTicket(): void {
  loginTicket = null;
  try { sessionStorage.removeItem(TICKET_KEY); } catch { /* nothing kept */ }
}

/** True when this page came with a question in its address (and this tab has not asked it before). */
export const hasArrival = (): boolean => arrived !== null;

let settled: Promise<void> | null = null;
/** Settles this tab's arrival once (the same answer however often it is asked): asks the older tabs, takes over the sign-in of one that is signed in, keeps the question for the top bar (readPending) and takes it out of the address. Resolves when it is done. */
export function settleArrival(): Promise<void> {
  if (!arrived) return Promise.resolve();
  clearRetired(); // a tab that was retired and is reused by a new click is the working copy again
  settled ??= relocate(undefined, undefined).then((found) => {
    rememberTaken(clickKey);
    cleanAddress();
    if (found.live) markTabSessionActive(); // an older tab of this browser was signed in: this tab is the same person's, from now on (the cookie is shared)
    rememberPending(arrived, found.live ? null : askedTicket);
  });
  return settled;
}

// The question about the older tabs is asked as soon as this page's code is here, not when the top bar has been built: the sign-in window then comes up a little sooner.
if (arrived) void settleArrival();
