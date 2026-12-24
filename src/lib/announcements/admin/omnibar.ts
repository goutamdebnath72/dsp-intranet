// src/lib/announcements/admin/omnibar.ts
//
// Omnibar responder for Announcement Management.
// Here I detect announcement admin intent and return the payload that renders AnnouncementAdminPanel in the modal.

import { needsSignIn } from "@/lib/search/signInNeeded";
import type { AnalyticsPayload } from "@/lib/employees/analytics";
import type { HospitalAnswer } from "@/lib/hospital/types";
import { detectAnnouncementAdminIntent } from "./intent";
import type { Authority } from "@/lib/facility/types";

export interface AnnouncementAdminOmnibarDeps {
  authority: (ticket: string) => Promise<Authority | null>;
  nameOf?: (ticket: string) => Promise<string | null>;
}

const message = (headline: string, tone: "unknown" | "no", text: string): AnalyticsPayload => {
  const card: HospitalAnswer = {
    title: "Announcement Manager",
    headline: { text: headline, tone },
    status: { tone: tone === "no" ? "closed" : "unknown", text },
  };
  return { kind: "count", answer: text, hospital: card };
};

export async function answerAnnouncementAdmin(
  typed: string,
  ticket: string | null,
  deps: AnnouncementAdminOmnibarDeps,
): Promise<AnalyticsPayload | null> {
  const intent = detectAnnouncementAdminIntent(typed);
  if (!intent) return null;

  if (!ticket) {
    return needsSignIn(message(
      "Please sign in",
      "unknown",
      "Managing plant announcements is only for the HOD of C&IT, or an authorised delegate. Please sign in with your ticket number first.",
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
      "Only the HOD of C&IT, or an authorised delegate, can publish or manage announcements.",
    );
  }

  if (intent.op === "delegate" && role !== "hod") {
    return message(
      "Not allowed",
      "no",
      "Only the HOD of C&IT can authorise or withdraw delegates for announcement management.",
    );
  }

  return {
    kind: "count",
    answer: "The Announcement Manager is open below.",
    announcementAdmin: {
      op: intent.op,
      role,
      ticket,
      ...who,
      ...(intent.prefill ? { prefill: intent.prefill } : {}),
    },
  } as any;
}
