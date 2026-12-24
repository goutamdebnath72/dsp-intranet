// src/lib/imsAccess/admin/omnibar.ts
//
// Omnibar responder for the IMS access manager. The sentence is read first (pure); only a sentence that IS such a request asks who the person is.
//   not signed in -> "Please sign in";  signed in without authority -> "Not allowed";  HOD or delegate -> the panel.

import { needsSignIn } from "@/lib/search/signInNeeded";
import type { AnalyticsPayload } from "@/lib/employees/analytics";
import type { HospitalAnswer } from "@/lib/hospital/types";
import type { Authority } from "@/lib/facility/types";
import { detectImsAccessAdminIntent } from "./intent";

export interface ImsAccessAdminOmnibarDeps {
  authority: (ticket: string) => Promise<Authority | null>;
  nameOf?: (ticket: string) => Promise<string | null>;
}

const message = (headline: string, tone: "unknown" | "no", text: string): AnalyticsPayload => {
  const card: HospitalAnswer = {
    title: "IMS access manager",
    headline: { text: headline, tone },
    status: { tone: tone === "no" ? "closed" : "unknown", text },
  };
  return { kind: "count", answer: text, hospital: card };
};

export async function answerImsAccessAdmin(typed: string, ticket: string | null, deps: ImsAccessAdminOmnibarDeps): Promise<AnalyticsPayload | null> {
  const intent = detectImsAccessAdminIntent(typed);
  if (!intent) return null;

  if (!ticket) {
    return needsSignIn(message("Please sign in", "unknown", "Authorising people for IMS is restricted to the HOD of C&IT, and to the people he has authorised. Please sign in with your ticket number first."));
  }

  const [role, name] = await Promise.all([
    deps.authority(ticket).catch(() => null),
    deps.nameOf ? deps.nameOf(ticket).catch(() => null) : Promise.resolve(null),
  ]);
  if (!role) return message("Not allowed", "no", "Only the HOD of C&IT, or a person he has authorised, can authorise or withdraw the admins and super admins of IMS.");
  if (intent.op === "delegate" && role !== "hod") return message("Not allowed", "no", "Only the HOD of C&IT can authorise or withdraw the people who manage IMS access.");

  const who = name && name.trim() ? { name: name.trim() } : {};
  return {
    kind: "count",
    answer: "The IMS access manager is open below.",
    imsAccessAdmin: { op: intent.op, role, ticket, ...who, ...(intent.prefill ? { prefill: intent.prefill } : {}) },
  } as unknown as AnalyticsPayload;
}
