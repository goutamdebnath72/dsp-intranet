// src/lib/stepUp/scopes.ts
//
// The places of this app that open only after a one-time code (the machinery is dsp-shared/stepUp; this file says WHICH places and WHO may ask for each).
//   admin       every admin page, all of equal weight (owner's rule): employees, PAX, holidays, circulars, announcements, contact access log, IMS access manager. One code, one pass (15 minutes) opens them all.
// A person may ask for a scope's code only while he is authorised for at least one tool of that scope (the HOD: all). To put a new tool behind a code, give it its scope here (scopeNameOfFacility) and call stepUpGuard in each of its routes.

import type { StepUpScope } from "dsp-shared/stepUp";
import { FACILITIES, type FacilityKey } from "@/lib/facility/registry";

export const STEP_UP_SCOPES = {
  admin: { name: "admin", opens: "the admin pages", ttlSec: 15 * 60 },
} as const satisfies Record<string, StepUpScope>;

export type ScopeName = keyof typeof STEP_UP_SCOPES;
export const isScopeName = (v: unknown): v is ScopeName => typeof v === "string" && Object.prototype.hasOwnProperty.call(STEP_UP_SCOPES, v);

export const scopeNameOfFacility = (_f: FacilityKey): ScopeName => "admin";
export const facilitiesOfScope = (s: ScopeName): FacilityKey[] => (Object.keys(FACILITIES) as FacilityKey[]).filter((f) => scopeNameOfFacility(f) === s);
