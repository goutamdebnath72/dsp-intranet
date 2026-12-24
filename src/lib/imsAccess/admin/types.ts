// src/lib/imsAccess/admin/types.ts
//
// My types for the IMS access manager (Modular Facility Kit): who may sign in to the Incident Management System as an ADMIN or as a SUPER ADMIN.
// The two lists live in ims.cit_roster (IMS project, sql/postgres/13_cit_role_roster.sql); IMS reads them when a person signs in. This tool is the one place where they are changed.

import type { AuditRow, DelegateView } from "@/lib/facility/types";

export type ImsAccessOp = "authorise" | "withdraw" | "delegate" | "history";

/** The two roles of IMS this tool gives, by the names IMS itself uses: sys_admin is shown as "Super admin", admin as "Admin". */
export type ImsRole = "sys_admin" | "admin";

export const IMS_ROLES: readonly ImsRole[] = ["sys_admin", "admin"];
export const IMS_ROLE_LABEL: Record<ImsRole, string> = { sys_admin: "Super admin", admin: "Admin" };

export const isImsRole = (v: unknown): v is ImsRole => v === "sys_admin" || v === "admin";

/** This is what the omnibar hands the panel when an authorised person asks for the IMS access manager. */
export interface ImsAccessAdminOpen {
  op: ImsAccessOp;
  /** hod is the HOD of C&IT (HOD_CIT_TICKET in constants.ts); delegate is a person the HOD authorised for this tool. */
  role: "hod" | "delegate";
  /** The ticket and the name of the signed-in person, taken from the session. */
  ticket: string;
  name?: string;
  /** The role named in the typed line ("authorise a super admin for ims"), when there was one. */
  prefill?: { imsRole?: ImsRole };
}

/** One person who may sign in to IMS as an admin or a super admin. */
export interface ImsAccessRowView {
  ticket: string;
  name: string;
  imsRole: ImsRole;
  designation: string;
  department: string;
}

/**
 * WHY a person's right is withdrawn: the only four cases there are (owner, 2026-12-12). Withdrawing never deletes anything: the roster line stays, marked with the day, the person who withdrew it and this reason.
 */
export type WithdrawReason = "retired" | "deceased" | "transferred" | "suspended";
export const WITHDRAW_REASONS: readonly WithdrawReason[] = ["retired", "deceased", "transferred", "suspended"];
export const WITHDRAW_REASON_LABEL: Record<WithdrawReason, string> = {
  retired: "Retired",
  deceased: "Deceased",
  transferred: "Transferred to another department",
  suspended: "Suspended (disciplinary action)",
};
export const isWithdrawReason = (v: unknown): v is WithdrawReason => typeof v === "string" && (WITHDRAW_REASONS as readonly string[]).includes(v);

export type ImsAuthoriseResult =
  | { status: "ok"; change: "added" | "changed" | "restored"; name: string }
  | { status: "already"; name: string }
  | { status: "forbidden" }
  /** Only the HOD of C&IT gives, changes or takes the Super admin right: a delegate may handle ordinary admins only. */
  | { status: "hod-only" }
  | { status: "invalid"; reason: string };

export type ImsWithdrawResult =
  | { status: "ok"; name: string }
  | { status: "invalid"; reason: string }
  | { status: "not-authorised" }
  | { status: "last-super-admin" }
  | { status: "hod-only" }
  | { status: "forbidden" };

export type ImsAccessDelegateView = DelegateView;
export type ImsAccessAuditView = AuditRow;
