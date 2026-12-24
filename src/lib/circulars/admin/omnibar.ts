// src/lib/circulars/admin/omnibar.ts
//
// This is my omnibar responder for Circular Management.
// It detects circular admin intent and returns the payload to render the CircularAdminPanel in the modal.

import { needsSignIn } from "@/lib/search/signInNeeded";
import type { AnalyticsPayload } from "@/lib/employees/analytics";
import type { HospitalAnswer } from "@/lib/hospital/types";
import { detectCircularAdminIntent } from "./intent";
import type { Authority } from "@/lib/facility/types";

export interface CircularAdminOmnibarDeps {
  authority: (ticket: string) => Promise<Authority | null>;
  nameOf?: (ticket: string) => Promise<string | null>;
}

const message = (headline: string, tone: "unknown" | "no", text: string): AnalyticsPayload => {
  const card: HospitalAnswer = {
    title: "Circular Manager",
    headline: { text: headline, tone },
    status: { tone: tone === "no" ? "closed" : "unknown", text },
  };
  return { kind: "count", answer: text, hospital: card };
};

export async function answerCircularAdmin(
  typed: string,
  ticket: string | null,
  deps: CircularAdminOmnibarDeps,
): Promise<AnalyticsPayload | null> {
  const intent = detectCircularAdminIntent(typed);
  if (!intent) return null;

  if (!ticket) {
    return needsSignIn(message(
      "Please sign in",
      "unknown",
      "Managing circulars is only for the HOD of C&IT, or an authorised delegate. Please sign in with your ticket number first.",
    ));
  }

  const [role, name] = await Promise.all([
    deps.authority(ticket).catch(() => null),
    deps.nameOf ? deps.nameOf(ticket).catch(() => null) : Promise.resolve(null),
  ]);

  const who = name && name.trim() ? { name: name.trim() } : {};

  if (!role) {
    return message(
      "Not allowed",
      "no",
      "Only the HOD of C&IT, or an authorised delegate, can post or manage circulars.",
    );
  }

  if (intent.op === "delegate" && role !== "hod") {
    return message(
      "Not allowed",
      "no",
      "Only the HOD of C&IT can authorise or withdraw delegates for circular management.",
    );
  }

  return {
    kind: "count",
    answer: "The Circular Manager is open below.",
    circularAdmin: {
      op: intent.op,
      role,
      ticket,
      ...who,
      ...(intent.prefill ? { prefill: intent.prefill } : {}),
    },
  } as any;
}
