"use client";

// src/components/ImsAccessAdminUi.tsx
//
// THE LOOK OF THE IMS ACCESS MANAGER: the same family as the PAX directory editor (teal frame, underline tabs, the same buttons, notices, rows and confirmation card; they are imported from PaxAdminUi, not copied).
// NOTHING HERE DECIDES ANYTHING: the state, the requests and every rule are in ImsAccessAdminPanel.tsx and on the server (src/lib/imsAccess/admin).

import React from "react";
import { DateTime } from "luxon";
import { KeyRound, Sparkles } from "lucide-react";
import { IST } from "dsp-shared/dates";
import type { ImsAccessAdminOpen, ImsAccessAuditView, ImsRole } from "@/lib/imsAccess/admin/types";
import { IMS_ROLE_LABEL, WITHDRAW_REASON_LABEL, isWithdrawReason } from "@/lib/imsAccess/admin/types";

export { AuthoriseCard, ConfirmCard, DANGER, FIELD, IconField, Notice, PersonRow, PRIMARY, SECONDARY } from "./PaxAdminUi";

export function ImsAccessShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative isolate overflow-clip rounded-3xl border border-teal-100/80 bg-gradient-to-br from-white via-slate-50 to-teal-50/80 p-4 shadow-[0_1.5rem_4.375rem_-1.75rem_rgba(13,148,136,0.45)] sm:p-5" data-ims-access="true">
      <span aria-hidden="true" className="pointer-events-none absolute -right-24 -top-28 -z-10 h-72 w-72 rounded-full bg-gradient-to-br from-teal-300/40 to-sky-300/30 blur-3xl" />
      <span aria-hidden="true" className="pointer-events-none absolute -bottom-32 -left-24 -z-10 h-72 w-72 rounded-full bg-gradient-to-tr from-emerald-200/40 to-cyan-200/30 blur-3xl" />
      <div className="space-y-4">{children}</div>
    </div>
  );
}

/** The top line: the title, then the name of the person who is logged in, then the role label, with the same gap between the three (as on the PAX editor). */
export function ImsAccessHeader({ authority, name }: { authority: ImsAccessAdminOpen["role"]; name?: string | null }) {
  const hod = authority === "hod";
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1" data-ims-access-header="true">
      <span className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-teal-500 via-cyan-500 to-sky-500 text-white shadow-lg shadow-teal-500/30"><KeyRound className="h-5 w-5" aria-hidden="true" /></span>
      <p className="text-base font-bold text-slate-900 [word-spacing:0.14em]" data-ims-access-title="true">IMS access manager</p>
      {name ? <p className="inline-flex items-center text-sm font-semibold text-slate-600 translate-y-px" data-ims-access-actor="true">{name}</p> : null}
      <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[0.6875rem] font-bold text-white shadow-xs ${hod ? "bg-gradient-to-r from-amber-400 to-orange-500" : "bg-gradient-to-r from-sky-500 to-teal-500"}`} data-role={authority}>
        <Sparkles className="h-3 w-3" aria-hidden="true" />
        {hod ? "HOD of C&IT" : "Authorised person"}
      </span>
    </div>
  );
}

export function ImsAccessTabs<T extends string>({ tabs, tab, onTab }: { tabs: Array<{ id: T; label: string; icon: React.ReactNode; show: boolean }>; tab: T; onTab: (id: T) => void }) {
  return (
    <div role="tablist" aria-label="IMS access manager" className="flex flex-wrap gap-x-1 border-b border-slate-200/80">
      {tabs.filter((t) => t.show).map((t) => (
        <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} onClick={() => onTab(t.id)}
          className={`relative -mb-px inline-flex items-center gap-2 rounded-t-xl border-b-[0.1875rem] px-4 py-3 text-sm font-semibold transition ${tab === t.id ? "border-teal-500 bg-gradient-to-t from-teal-50/90 to-transparent text-teal-700" : "border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-800"}`}>
          {t.icon}{t.label}
        </button>
      ))}
    </div>
  );
}

/** The small label of a role: Super admin in indigo, Admin in teal. */
export function RoleChip({ role }: { role: ImsRole }) {
  return <span data-ims-role={role} className={`ml-2 rounded-full px-2 py-0.5 text-xs font-semibold ${role === "sys_admin" ? "bg-indigo-100 text-indigo-800" : "bg-teal-100 text-teal-800"}`}>{IMS_ROLE_LABEL[role]}</span>;
}

const WHAT: Record<string, string> = { authorise: "Authorised", modify: "Role changed", withdraw: "Withdrawn", grant: "Delegate authorised", revoke: "Delegate withdrawn" };
const DOT: Record<string, string> = { authorise: "bg-emerald-500 ring-emerald-100", modify: "bg-amber-500 ring-amber-100", withdraw: "bg-rose-500 ring-rose-100", grant: "bg-sky-500 ring-sky-100", revoke: "bg-slate-400 ring-slate-100" };

const roleOf = (v: unknown): string => {
  const r = (v as { imsRole?: unknown } | null)?.imsRole;
  return r === "sys_admin" || r === "admin" ? IMS_ROLE_LABEL[r] : "";
};

/** The recent changes, newest first: when, what (with the role), whom, and who did it. */
export function ImsAccessHistoryList({ history }: { history: ImsAccessAuditView[] }) {
  if (history.length === 0) return <p className="rounded-2xl border border-dashed border-slate-300 bg-white/60 px-4 py-6 text-center text-sm text-slate-500">No change has been made from this panel yet.</p>;
  return (
    <div className="overflow-auto rounded-2xl border border-slate-200 bg-white shadow-xs" data-ims-access-history="true">
      <table className="min-w-full text-left text-xs sm:text-sm">
        <thead className="sticky top-0 bg-slate-50/95 text-slate-500 backdrop-blur-sm">
          <tr>
            <th scope="col" className="whitespace-nowrap px-4 py-2.5 font-semibold">When</th>
            <th scope="col" className="px-3 py-2.5 font-semibold">What</th>
            <th scope="col" className="px-3 py-2.5 font-semibold">Person</th>
            <th scope="col" className="px-3 py-2.5 font-semibold">Done by</th>
          </tr>
        </thead>
        <tbody>
          {history.map((h, i) => {
            const now = roleOf(h.after), was = roleOf(h.before);
            const why = isWithdrawReason(h.note) ? WITHDRAW_REASON_LABEL[h.note] : "";
            const detail = h.action === "modify" ? `${was} to ${now}` : h.action === "authorise" ? [now, h.note].filter(Boolean).join(" · ") : h.action === "withdraw" ? [was, why].filter(Boolean).join(" · ") : "";
            return (
              <tr key={i} className="border-t border-slate-100 align-top transition hover:bg-slate-50/70">
                <td className="whitespace-nowrap px-4 py-2 text-slate-600">{DateTime.fromISO(h.at).setZone(IST).setLocale("en-IN").toLocaleString({ dateStyle: "medium", timeStyle: "short" })}</td>
                <td className="px-3 py-2 text-slate-800">
                  <span className="flex items-center gap-2"><span aria-hidden="true" className={`inline-block h-2.5 w-2.5 shrink-0 rounded-full ring-4 ${DOT[h.action] ?? "bg-slate-400 ring-slate-100"}`} /><span className="font-semibold">{WHAT[h.action] ?? h.action}</span></span>
                  {detail && <span className="block pl-5 text-xs text-slate-500">{detail}</span>}
                </td>
                <td className="px-3 py-2 text-slate-800"><span className="font-semibold">{h.targetName || "—"}</span> {h.targetTicket && <span className="whitespace-nowrap text-slate-500">({h.targetTicket})</span>}</td>
                <td className="px-3 py-2 text-slate-800"><span className="font-semibold">{h.actorName}</span> <span className="whitespace-nowrap text-slate-500">({h.actorTicket})</span><span className="block text-xs text-slate-500">{h.actorRole === "hod" ? "HOD of C&IT" : "authorised person"}</span></td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
