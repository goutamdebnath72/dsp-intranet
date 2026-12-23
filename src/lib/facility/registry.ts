// src/lib/facility/registry.ts
//
// These are the tools that use the shared kit; add one line here for a new tool. `lock` is the name of the tool's global write lock (two saves of one tool never run at the same moment): I kept the SAME words the employee manager
// and the PAX editor already used, so moving them onto the kit changes nothing about how they lock.

export const FACILITIES = {
  // allowNonExecutive: the HOD may give this tool to a non-executive (after confirming). My rule (2 Nov 2026): every tool allows it except the Contact Access Log (not built yet; it will say false).
  employee: { label: "Employee manager", lock: "employee_roster", allowNonExecutive: true },
  // imsAdminsByDefault: every admin and super admin of IMS holds the right unless the HOD withdraws it (src/lib/facility/defaultHolders.ts; owner's decision, 2026-12-22)
  pax: { label: "PAX directory editor", lock: "pax_directory", allowNonExecutive: true, imsAdminsByDefault: true },
  holiday: { label: "Holiday manager", lock: "holiday_year", allowNonExecutive: true },
  circular: { label: "Circular manager", lock: "circulars", allowNonExecutive: true },
  announcement: { label: "Announcement manager", lock: "announcements", allowNonExecutive: true },
  access_log: { label: "Contact access log", lock: "access_log", allowNonExecutive: false },
  // The admins and super admins of the Incident Management System (ims.cit_roster). Any employee may be authorised for it: the HOD may give the tool to a non-executive, after confirming, like most tools.
  ims_access: { label: "IMS access manager", lock: "ims_access", allowNonExecutive: true },
} as const;

export type FacilityKey = keyof typeof FACILITIES;

/** Does every admin and super admin of IMS hold this tool by default (until the HOD withdraws it)? */
export const hasDefaultHolders = (f: FacilityKey): boolean => (FACILITIES[f] as { imsAdminsByDefault?: boolean }).imsAdminsByDefault === true;

export const isFacilityKey = (k: unknown): k is FacilityKey => typeof k === "string" && Object.prototype.hasOwnProperty.call(FACILITIES, k);

/** This is the statement that takes a tool's global write lock for the rest of the transaction. */
export const lockSql = (f: FacilityKey): string => `SELECT pg_advisory_xact_lock(hashtext('${FACILITIES[f].lock}')::bigint)`;
