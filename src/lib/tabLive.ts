// src/lib/tabLive.ts
//
// "IS THE INTRANET ALREADY OPEN IN ANOTHER TAB OF THIS BROWSER?", asked by a tab that a link has just opened with a question in it (src/lib/launch.ts; IMS's "Open the PAX editor"). The intranet is meant to be open ONCE, and where the person is looking: the NEW tab
// (it appears next to the tab the link was clicked in) becomes the working copy, and the older tab or tabs are RETIRED (they show a note and try to close). So:
//   - if an older tab is open and signed in, the new tab takes over its sign-in (the cookie is shared; the new tab only has to be marked as signed in, src/lib/tabMarker.ts) and the question is asked there, without a sign-in;
//   - if the older tab is not signed in, the new tab asks the question itself (sign-in window first);
//   - if no older tab is open, nothing is retired and the new tab does the work, as before.
// A fresh tab on its own (no question in the address) is still never signed in: the take-over is only for a tab opened by such a link, and only from a tab of this same browser that is signed in at that moment (same origin only, nothing leaves the machine).
// Two short messages on a BroadcastChannel:  offer (the new tab asks "who is there?")  ->  here (each open tab answers: its name, and whether it is signed in)  ->  retire (the new tab tells those tabs they are no longer needed).
const CHANNEL = "dsp-intranet-launch";
// Every open tab also holds this lock for as long as it lives (Web Locks: the browser lets go of it by itself when the tab closes or crashes). A new tab can therefore see AT ONCE whether any other tab is open: with none, it does not wait for an answer
// that will never come (that waiting showed as a visible delay before the search window opened).
const LOCK = "dsp-intranet-open-tab";

type Message =
  | { kind: "offer"; id: string; from: string }
  | { kind: "here"; id: string; tab: string; live: boolean }
  | { kind: "retire"; id: string; tabs: string[] };

const newId = (): string => Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);

/** This tab's own name. A tab that asks must not answer itself (its own page listens on the same channel). */
const TAB_ID = newId();

/** How long a new tab waits for older tabs to answer. A tab of the same browser answers in a few milliseconds, but a busy one (a heavy page, a rebuild in development) can need a second; only a tab with no sibling waits the whole time. */
export const ANSWER_WAIT_MS = 1200;
/** Once the first tab has answered, how long the others get to answer as well. */
const MORE_ANSWERS_MS = 150;

// One line in the browser console (development captures it into .browser-console.log): what became of the question this tab was opened with, so a take-over that did not happen can be traced.
const browserName = (): string => (typeof navigator === "undefined" ? "?" : navigator.userAgent.replace(/^Mozilla\/5\.0 /, "").slice(0, 110));
// the diagnostic lines ([LAUNCH], read in .browser-console.log) are for the development server only: a production page prints nothing
const say = (line: string): void => { if (process.env.NODE_ENV !== "production" && typeof console !== "undefined") console.warn(`[LAUNCH] ${line} | ${browserName()}`); };

// A retired tab stays retired when its page is loaded again (the development server reloads open pages): it is kept in sessionStorage, so the older copy does not come back to life and answer new tabs.
const RETIRED_KEY = "is_tab_retired";
export function isRetired(): boolean {
  try { return sessionStorage.getItem(RETIRED_KEY) === "true"; } catch { return false; }
}
/** The tab is the working copy again (a link has reused it by name): it is no longer retired. */
export function clearRetired(): void {
  try { sessionStorage.removeItem(RETIRED_KEY); } catch { /* nothing to clear */ }
}
function markRetired(): void {
  try { sessionStorage.setItem(RETIRED_KEY, "true"); } catch { /* storage refused: only a reload would bring this tab back */ }
}

/**
 * An open tab says it is there, for as long as the page lives: it answers a new tab's offer ("here", and whether it is signed in at that moment, `isLive`), and holds the lock. When told to retire it calls `onRetire`, lets go of the lock and stops answering.
 * Returns the function that stops all of it.
 */
export function keepTabListed(opts: { isLive: () => boolean; onRetire: () => void }, me: string = TAB_ID): () => void {
  if (typeof BroadcastChannel === "undefined") return () => undefined;
  const channel = new BroadcastChannel(CHANNEL);
  let release: (() => void) | null = null;
  let stopped = false;
  const stop = () => {
    stopped = true;
    (release as (() => void) | null)?.();
    channel.close();
  };
  if (typeof navigator !== "undefined" && navigator.locks) {
    void navigator.locks.request(LOCK, { mode: "shared" }, () => new Promise<void>((res) => { release = res; if (stopped) res(); else say(`this tab is open and can be found by a new tab (${location.origin})`); })).catch((e) => say(`this tab could not register itself: ${String(e)}`));
  } else say(`this browser has no Web Locks: other tabs cannot see this tab at once (${typeof location === "undefined" ? "" : location.origin})`);
  channel.onmessage = (e: MessageEvent<Message>) => {
    const m = e.data;
    if (m.kind === "offer" && m.from !== me) channel.postMessage({ kind: "here", id: m.id, tab: me, live: opts.isLive() } satisfies Message);
    else if (m.kind === "retire" && m.tabs.includes(me)) {
      say("this tab is retired: the intranet continues in a newer tab");
      markRetired();
      stop();
      opts.onRetire();
    }
  };
  return stop;
}

/** How many tabs hold the lock (0 = none), or null when this browser cannot tell. */
async function tabsOpen(): Promise<number | null> {
  if (typeof navigator === "undefined" || !navigator.locks?.query) return null;
  try {
    const state = await navigator.locks.query();
    return (state.held ?? []).filter((l) => l.name === LOCK).length;
  } catch {
    return null;
  }
}

export interface Relocation {
  /** An older tab answered. */
  found: boolean;
  /** One of the tabs that answered is signed in. */
  live: boolean;
}

/** Asks the older tabs, and when some answer, tells them to retire. Gives what was found. With no tab open it answers at once (the lock); with a browser that cannot tell, it waits up to `waitMs` for an answer. */
export async function relocate(waitMs: number = ANSWER_WAIT_MS, from: string = TAB_ID): Promise<Relocation> {
  if (typeof BroadcastChannel === "undefined") return { found: false, live: false };
  const open = await tabsOpen();
  if (open === 0) { say(`no older intranet tab is open (${location.origin}): this tab does the work itself`); return { found: false, live: false }; }
  return new Promise((resolve) => {
    const channel = new BroadcastChannel(CHANNEL);
    const id = newId();
    const replies: { tab: string; live: boolean }[] = [];
    let moreTimer: ReturnType<typeof setTimeout> | undefined;
    const finish = () => {
      clearTimeout(timer);
      clearTimeout(moreTimer);
      if (replies.length) channel.postMessage({ kind: "retire", id, tabs: replies.map((r) => r.tab) } satisfies Message);
      const live = replies.some((r) => r.live);
      say(replies.length ? `${replies.length} older tab(s) found (${live ? "signed in: this tab takes over the sign-in" : "not signed in"}) and retired` : `${open === null ? "this browser cannot count the open tabs" : `${open} other tab(s) are open`} but none answered within ${waitMs} ms: this tab does the work itself`);
      setTimeout(() => channel.close(), 100); // the message is on its way before the channel goes
      resolve({ found: replies.length > 0, live });
    };
    const timer = setTimeout(finish, waitMs);
    channel.onmessage = (e: MessageEvent<Message>) => {
      const m = e.data;
      if (m.kind !== "here" || m.id !== id) return;
      replies.push({ tab: m.tab, live: m.live });
      moreTimer ??= setTimeout(finish, MORE_ANSWERS_MS);
    };
    channel.postMessage({ kind: "offer", id, from } satisfies Message);
  });
}

// A QUESTION THAT HAS ARRIVED BUT NOT YET BEEN ASKED survives the page being loaded again (the development server rebuilds and reloads open pages, and a page can be reloaded by hand): it is kept in this tab's sessionStorage, and the top bar asks it
// when it comes up again. It is forgotten as soon as the search window has taken it (clearPending), and after two minutes in any case.
const PENDING_KEY = "is_launch_question_pending";
const PENDING_MS = 120_000;
export interface PendingQuestion { question: string; ticket: string | null }

export function rememberPending(question: string, ticket: string | null): void {
  try { sessionStorage.setItem(PENDING_KEY, JSON.stringify({ question, ticket, at: Date.now() })); } catch { /* storage refused: the question is asked now, only a reload would lose it */ }
}
export function clearPending(): void {
  try { sessionStorage.removeItem(PENDING_KEY); } catch { /* nothing to clear */ }
}
/** The question waiting in this tab, or null. */
export function readPending(): PendingQuestion | null {
  try {
    const raw = sessionStorage.getItem(PENDING_KEY);
    if (!raw) return null;
    const v = JSON.parse(raw) as { question?: unknown; ticket?: unknown; at?: unknown };
    if (typeof v.question !== "string" || typeof v.at !== "number" || Date.now() - v.at > PENDING_MS) { clearPending(); return null; }
    return { question: v.question, ticket: typeof v.ticket === "string" ? v.ticket : null };
  } catch {
    return null;
  }
}

