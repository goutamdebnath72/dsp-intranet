"use client";

// This is the single, authoritative gate between next-auth's raw session
// state and every part of the app that needs to know "is the user really
// signed in, right now, in this tab."
//
// Why this exists: next-auth's own session cookie is (by design, for its
// own token-validity purposes) a normal persistent cookie -- it survives a
// full browser close, not just a tab close. I additionally want a
// tab-scoped "sign out when the tab/browser is closed" behaviour, tracked via
// a sessionStorage marker (which the browser genuinely does clear on tab
// close). The problem: on a freshly (re)opened tab with a still-valid
// leftover cookie, next-auth's useSession() legitimately resolves to
// "authenticated" before anything has had a chance to check the
// sessionStorage marker -- and if every component that cares about sign-in
// state calls useSession() directly, each one independently renders that
// stale "authenticated" flash for itself, however briefly. Patching each
// component after the fact (hide the notification faster, hide the name
// faster) doesn't fix the race, it just narrows the window per-component and
// leaves it open for every future one.
//
// My fix is architectural: nothing in the app is allowed to read raw
// next-auth session state to decide what to show. Everything goes through
// useVerifiedSession() below, which only ever reports "authenticated" once
// the tab-liveness marker has actually been checked -- so I never expose the stale flash
// anywhere, now or for any component added later.

import { createContext, useContext, useEffect, useState } from "react";
import { useSession, signOut } from "next-auth/react";
import type { Session } from "next-auth";
import { hasArrival, settleArrival } from "@/lib/launch";
import { isRetired, keepTabListed } from "@/lib/tabLive";
import { TAB_MARKER_KEY, isTabSessionActive, markTabSessionActive } from "@/lib/tabMarker";

/**
 * This is the single source of truth for the tab-liveness marker's key name.
 * Anything that needs to mark "a real sign-in just happened in this tab"
 * should call markTabSessionActive() below and not touch sessionStorage
 * directly, so I never have to duplicate or re-type this key elsewhere.
 */
// (the key and the two functions live in src/lib/tabMarker.ts; they are re-exported here for the components that already import them from this file)
export { markTabSessionActive, isTabSessionActive };

type VerifiedSessionValue =
  | { data: Session; status: "authenticated" }
  | { data: null; status: "unauthenticated" | "loading" };

const VerifiedSessionContext = createContext<VerifiedSessionValue>({
  data: null,
  status: "loading",
});

export function SessionGuard({ children }: { children: React.ReactNode }) {
  const { data: rawSession, status: rawStatus } = useSession();
  const [verified, setVerified] = useState<VerifiedSessionValue>({
    data: null,
    status: "loading",
  });

  // A tab opened by such a link does nothing about the sign-in until its arrival is settled (the other tabs are asked first): a new tab's clearing of "a leftover cookie" (below) would sign the OTHER tab out as well, the cookie being shared
  const [arrivalSettled, setArrivalSettled] = useState(false);
  useEffect(() => {
    let cancelled = false;
    void settleArrival().then(() => { if (!cancelled) setArrivalSettled(true); });
    return () => { cancelled = true; };
  }, []);

  // THIS TAB IS FOUND BY A NEW TAB, and may be retired by it (src/lib/tabLive.ts): the intranet is open once, in the tab a link has just opened (IMS's "Open the PAX editor"). A retired tab shows a note, and closes itself where the browser allows that.
  // It starts to be found only after its own arrival is settled: two links clicked at once must not retire each other.
  const [retired, setRetired] = useState(false);
  useEffect(() => { if (isRetired()) setRetired(true); }, []); // loaded again after it was retired: still retired
  useEffect(() => {
    if (!arrivalSettled || isRetired()) return;
    return keepTabListed({
      isLive: isTabSessionActive,
      onRetire: () => {
        setRetired(true);
        window.close(); // allowed only for a tab that a script or a link opened; for any other the note stays
      },
    });
  }, [arrivalSettled]);

  useEffect(() => {
    if (!arrivalSettled) return;
    if (rawStatus === "loading") {
      // A tab with no live-login marker (a freshly opened tab) cannot be signed in, whatever any cookie says,
      // so there is nothing to wait for: I report "unauthenticated" at once instead of leaving the screen blank
      // until the network answers. A tab WITH the marker really is signed in, so it waits for its session data.
      const tabIsLive =
        typeof window !== "undefined" &&
        sessionStorage.getItem(TAB_MARKER_KEY) === "true";
      setVerified(
        tabIsLive || hasArrival() // a tab that came with a question waits for the session to be known: a leftover cookie has to be cleared before the question is asked
          ? { data: null, status: "loading" }
          : { data: null, status: "unauthenticated" },
      );
      return;
    }

    if (rawStatus === "unauthenticated") {
      setVerified({ data: null, status: "unauthenticated" });
      return;
    }

    // From here on rawStatus === "authenticated" -- this is exactly the
    // moment that used to be trusted blindly. I verify it against this tab's
    // own liveness marker before ever exposing it downstream.
    const tabIsLive =
      typeof window !== "undefined" &&
      sessionStorage.getItem(TAB_MARKER_KEY) === "true";

    if (tabIsLive && rawSession) {
      setVerified({ data: rawSession, status: "authenticated" });
    } else {
      // A leftover, still-valid cookie from before this tab was opened (or
      // reopened after being closed). I never let "authenticated" reach any
      // consumer for this -- I report unauthenticated immediately and clear
      // the stale cookie in the background. No component ever sees the
      // in-between state, so there is nothing left to flash.
      // When this tab came with a question the cookie must be gone BEFORE the tab says "unauthenticated": the question is asked the moment it does, and the server answers by the cookie
      if (hasArrival()) void signOut({ redirect: false }).finally(() => setVerified({ data: null, status: "unauthenticated" }));
      else {
        setVerified({ data: null, status: "unauthenticated" });
        signOut({ redirect: false });
      }
    }
  }, [rawStatus, rawSession, arrivalSettled]);

  return (
    <VerifiedSessionContext.Provider value={verified}>
      {children}
      {retired && (
        <div role="status" className="fixed inset-0 z-[300] grid place-items-center bg-white p-6 text-center">
          <div className="max-w-md">
            <p className="text-lg font-semibold text-neutral-900">The DSP Intranet continues in your newer tab</p>
            <p className="mt-2 text-sm text-neutral-600">This tab is not needed any more. You can close it.</p>
          </div>
        </div>
      )}
    </VerifiedSessionContext.Provider>
  );
}

/**
 * Use this hook in every component that needs to know "is this user really signed in right now" -- never next-auth's useSession() directly --
 * that is how I keep the stale-cookie flash described above from leaking into any UI.
 */
export function useVerifiedSession() {
  return useContext(VerifiedSessionContext);
}
