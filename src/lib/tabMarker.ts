// src/lib/tabMarker.ts
//
// THE TAB-LIVENESS MARKER: "a real sign-in happened in THIS tab". A tab-scoped sessionStorage key (the browser clears it when the tab closes), so a sign-in lives only as long as its tab, whatever the shared cookie says (SessionGuard).
// Anything that has to mark or read it goes through here, so the key name is written once. (SessionGuard re-exports both functions for the components that already import them from there.)
export const TAB_MARKER_KEY = "is_session_active";

export function markTabSessionActive(): void {
  if (typeof window !== "undefined") sessionStorage.setItem(TAB_MARKER_KEY, "true");
}

/** True when THIS tab has a real sign-in of its own (a person signed in here). A tab that has not is, by the tab rule, signed out whatever any cookie says. */
export function isTabSessionActive(): boolean {
  return typeof window !== "undefined" && sessionStorage.getItem(TAB_MARKER_KEY) === "true";
}
