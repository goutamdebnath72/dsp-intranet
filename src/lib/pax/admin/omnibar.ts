// src/lib/pax/admin/omnibar.ts
//
// THE SEARCH BAR AND THE PAX EDITOR (step 64a). When a sentence means "change the PAX directory" (intent.ts), the omnibar either
//   - opens the editor (a panel in the answer area) for the HOD of C&IT, for the IMS admins and super admins (by default, until the HOD withdraws it) and for an executive he has authorised,
//   - or says plainly why not: nobody is signed in; the person has no authority; a delegate asked to authorise somebody (only the HOD does that).
// The decision uses the SIGN-IN's ticket (the omnibar's userKey), never anything typed. I read the sentence first (pure); I ask the database only when it IS such a sentence.

import { needsSignIn } from "@/lib/search/signInNeeded";
import type { AnalyticsPayload } from "@/lib/employees/analytics";
import type { HospitalAnswer } from "@/lib/hospital/types";
import { detectPaxAdminIntent } from "./intent";
import type { Authority } from "./store";

export interface PaxAdminOmnibarDeps {
  authority: (ticket: string) => Promise<Authority | null>;
  /** I send the signed-in person's name with the answer (optional: without it the panel asks for the name itself). */
  nameOf?: (ticket: string) => Promise<string | null>;
}

const message = (headline: string, tone: "unknown" | "no", text: string): AnalyticsPayload => {
  const card: HospitalAnswer = { title: "PAX directory", headline: { text: headline, tone }, status: { tone: tone === "no" ? "closed" : "unknown", text } };
  return { kind: "count", answer: text, hospital: card };
};

export async function answerPaxAdmin(typed: string, ticket: string | null, deps: PaxAdminOmnibarDeps): Promise<AnalyticsPayload | null> {
  const intent = detectPaxAdminIntent(typed);
  if (!intent) return null;
  if (!ticket) {
    return needsSignIn(message("Please sign in", "unknown", "Changing PAX numbers is only for the HOD of C&IT, an IMS administrator or an executive the HOD has authorised. Sign in with your ticket number."));
  }
  // I ask for the authority and the NAME together (no extra waiting): the name rides along with the answer that opens the panel, so its header has it on the very first paint (step 67b)
  const [role, name] = await Promise.all([deps.authority(ticket).catch(() => null), deps.nameOf ? deps.nameOf(ticket).catch(() => null) : Promise.resolve(null)]);
  const who = name && name.trim() ? { name: name.trim() } : {};
  if (!role) {
    return message("Not allowed", "no", "Only the HOD of C&IT, an IMS administrator or an executive the HOD has authorised can change the PAX directory.");
  }
  if (intent.op === "delegate" && role !== "hod") {
    return message("Not allowed", "no", "Only the HOD of C&IT can authorise an executive, or withdraw the authority of one.");
  }
  return { kind: "count", answer: "The PAX directory editor is open below.", paxAdmin: { op: intent.op, role, ...who, ...(intent.prefill ? { prefill: intent.prefill } : {}) } };
}
