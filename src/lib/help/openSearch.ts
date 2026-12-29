// src/lib/help/openSearch.ts
//
// Opens the search window and asks a question in it AT ONCE, from any component of the page (my request, 2026-12-29: the "+" of the People & Events calendar takes an authorised person straight to the Holiday Manager's "Confirm it is you" page).
// It uses the road a question that came with the address already takes (TopBar's launchQuestion): the window opens, the question is asked as the signed-in person, and a visitor who is not signed in gets the sign-in window. Nothing is typed and no Enter is needed.
// (TopBar's "Try it" of the guide is the other road: it only TYPES the question, for the reader to change and send.)

import { OMNIBAR_ASK_EVENT } from "@/lib/help/sampleQuestions";

export function askInSearchWindow(question: string): void {
  if (typeof window === "undefined" || !question.trim()) return;
  window.dispatchEvent(new CustomEvent(OMNIBAR_ASK_EVENT, { detail: { question } }));
}
