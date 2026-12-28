"use client";

// src/components/ImsAccessAdminPanel.tsx
//
// THE IMS ACCESS MANAGER. It opens in the answer area of the search bar when the HOD of C&IT (or a person he has authorised) asks to authorise or withdraw the ADMINS and SUPER ADMINS of the Incident Management System.
// THE DOOR is not here: the page is drawn inside <StepUpGate scope="admin"> (dsp-shared/StepUpDoor), so nothing below is shown or asked for until a one-time code, sent to the person's own phone, has been typed (the same code and pass as every other admin page).
// A CHANGE also asks for the person's password again (the field under the tabs), and the Super admin right is the HOD's alone.
// Four tabs, named like the other management pages: Authorise, Withdraw, Authorised people (the HOD only: who may use this page), Recent changes.
// Nothing is protected by what this panel hides: the SERVER decides who may do what (src/lib/imsAccess/admin/api.ts). IMS reads the list on every request, so a change works at once (within a few seconds, even for a person who is signed in). A withdrawal deletes nothing: the person's line stays, marked with the reason.
// I use plain text only (React escapes it) and no <form> tag: the search modal already holds a text area, and forms must not nest. Enter in a field does the same as its button.

import SlideTrack from "dsp-shared/SlideTrack";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { DateTime } from "luxon";
import { IST } from "dsp-shared/dates";
import { AlertTriangle, History, KeyRound, Lock, ShieldCheck, UserMinus, UserPlus, Users } from "lucide-react";
import type { ImsAccessAdminOpen, ImsAccessAuditView, ImsAccessDelegateView, ImsAccessRowView, ImsRole } from "@/lib/imsAccess/admin/types";
import { IMS_ROLE_LABEL, WITHDRAW_REASONS, WITHDRAW_REASON_LABEL, type WithdrawReason } from "@/lib/imsAccess/admin/types";
import { NonExecutiveAsk } from "./facility/NonExecutive";
import { LoadingMessage } from "@/components/tools/LoadingMessage";
import { AuthoriseCard, ConfirmCard, DANGER, FIELD, IconField, ImsAccessHeader as Header, ImsAccessHistoryList, ImsAccessShell, ImsAccessTabs, Notice, PersonRow, PRIMARY, RoleChip, SECONDARY } from "./ImsAccessAdminUi";

type Tab = "authorise" | "withdraw" | "people" | "history";
type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
type Found = { ticket: string; name: string; designation: string; department: string; nonExecutive: boolean };

/** A request that is not answered in this time ends with a message: I never want a form to stay greyed (busy) for ever. */
const REQUEST_TIMEOUT_MS = 20_000;

async function call(payload: Json, url = "/api/ims-access/admin"): Promise<{ ok: boolean; status: number; body: Json }> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), REQUEST_TIMEOUT_MS);
  try {
    const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload), credentials: "same-origin", signal: ctl.signal });
    let body: Json = {};
    try {
      body = await res.json();
    } catch {
      body = {};
    }
    return { ok: res.ok, status: res.status, body };
  } catch {
    return { ok: false, status: 0, body: { error: "The network did not answer. Please try again." } };
  } finally {
    clearTimeout(timer);
  }
}

const tabFor = (op: ImsAccessAdminOpen["op"]): Tab => (op === "withdraw" ? "withdraw" : op === "delegate" ? "people" : op === "history" ? "history" : "authorise");
const dayOf = (iso: string) => DateTime.fromISO(iso).setZone(IST).setLocale("en-IN").toLocaleString({ dateStyle: "medium" });

export function ImsAccessAdminPanel({ open }: { open: ImsAccessAdminOpen }) {
  const isHod = open.role === "hod";
  const [tab, setTab] = useState<Tab>(tabFor(open.op));
  const [busy, setBusy] = useState(false);
  // the password for a change
  const [password, setPassword] = useState("");
  const [notice, setNotice] = useState<{ tone: "ok" | "warn" | "error"; text: string } | null>(null);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  // who may sign in to IMS now (null = still loading)
  const [people, setPeople] = useState<ImsAccessRowView[] | null>(null);
  // authorise
  const [imsRole, setImsRole] = useState<ImsRole>(open.prefill?.imsRole ?? "admin");
  const [who, setWho] = useState("");
  const [found, setFound] = useState<Found[] | null>(null);
  // withdraw
  const [withdrawing, setWithdrawing] = useState<ImsAccessRowView | null>(null);
  const [reason, setReason] = useState<WithdrawReason | null>(null);
  // authorised people (delegates of this page)
  const [delegates, setDelegates] = useState<ImsAccessDelegateView[] | null>(null);
  const [delWho, setDelWho] = useState("");
  const [delFound, setDelFound] = useState<Found[] | null>(null);
  const [asking, setAsking] = useState<string | null>(null);
  const [revoking, setRevoking] = useState<ImsAccessDelegateView | null>(null);
  // recent changes
  const [history, setHistory] = useState<ImsAccessAuditView[] | null>(null);

  /** One request at a time: the buttons are greyed (busy) while it runs, and a failure is a message, never a stuck panel. */
  const guard = useCallback(async <T,>(fn: () => Promise<T>): Promise<T | null> => {
    setBusy(true);
    try { return await fn(); } finally { if (alive.current) setBusy(false); }
  }, []);
  const fail = (r: { status: number; body: Json }) => {
    if (r.body.code === "password" || r.body.code === "password_locked") setPassword("");
    setNotice({ tone: "error", text: String(r.body.error ?? (r.status === 403 ? "You are not allowed to do this." : "This could not be done just now. Please try again.")) });
  };

  const refreshPeople = useCallback(async () => {
    const r = await call({ op: "list" });
    if (!alive.current) return;
    if (r.ok) setPeople((r.body.people as ImsAccessRowView[]) ?? []);
    else { setPeople([]); fail(r); }
  }, []);
  const refreshDelegates = useCallback(async () => {
    const r = await call({ op: "delegates" });
    if (!alive.current) return;
    if (r.ok) setDelegates((r.body.delegates as ImsAccessDelegateView[]) ?? []); else fail(r);
  }, []);
  const refreshHistory = useCallback(async () => {
    const r = await call({ op: "audit" });
    if (!alive.current) return;
    if (r.ok) setHistory((r.body.audit as ImsAccessAuditView[]) ?? []); else fail(r);
  }, []);

  useEffect(() => { void refreshPeople(); }, [refreshPeople]);
  useEffect(() => {
    if (tab === "people" && isHod && delegates === null) void refreshDelegates();
    if (tab === "history" && history === null) void refreshHistory();
  }, [tab, isHod, delegates, history, refreshDelegates, refreshHistory]);

  async function search(q: string, into: (p: Found[]) => void) {
    setAsking(null);
    const r = await guard(() => call({ op: "find-person", q }));
    if (!r || !alive.current) return;
    if (!r.ok) return fail(r);
    into((r.body.people as Found[]) ?? []);
  }

  // ---- authorise ----
  const roleOfTicket = (t: string): ImsRole | null => people?.find((p) => p.ticket === t)?.imsRole ?? null;
  async function authorise(p: Found) {
    const r = await guard(() => call({ op: "authorise", ticket: p.ticket, imsRole, password }));
    if (!r || !alive.current) return;
    if (!r.ok) return fail(r);
    const res = r.body.result as Json;
    if (res.status !== "invalid") setPassword("");
    if (res.status === "hod-only") return setNotice({ tone: "error", text: "Only the HOD of C&IT can give, change or take away the Super admin right." });
    if (res.status === "ok") {
      setNotice({ tone: "ok", text: res.change === "changed" ? `${p.name} is now ${IMS_ROLE_LABEL[imsRole]} of IMS, at once.` : res.change === "restored" ? `${p.name} is authorised again as ${IMS_ROLE_LABEL[imsRole]} of IMS, at once. The earlier withdrawal stays in the history.` : `${p.name} is authorised as ${IMS_ROLE_LABEL[imsRole]} of IMS, at once.` });
      setFound(null);
      setWho("");
      setHistory(null);
      void refreshPeople();
    } else if (res.status === "already") setNotice({ tone: "ok", text: `${p.name} is already ${IMS_ROLE_LABEL[imsRole]} of IMS.` });
    else if (res.status === "forbidden") setNotice({ tone: "error", text: "You are not allowed to do this." });
    else setNotice({ tone: "error", text: String(res.reason ?? "This person cannot be authorised.") });
  }

  // ---- withdraw ----
  async function confirmWithdraw() {
    if (!withdrawing || !reason) return;
    const r = await guard(() => call({ op: "withdraw", ticket: withdrawing.ticket, reason, password }));
    if (!r || !alive.current) return;
    if (!r.ok) return fail(r);
    const res = r.body.result as Json;
    setPassword("");
    if (res.status === "hod-only") { setWithdrawing(null); setReason(null); return setNotice({ tone: "error", text: "Only the HOD of C&IT can take away the Super admin right." }); }
    if (res.status === "ok") setNotice({ tone: "ok", text: `${withdrawing.name} is withdrawn from IMS as ${IMS_ROLE_LABEL[withdrawing.imsRole]}, at once (${WITHDRAW_REASON_LABEL[reason].toLowerCase()}). Nothing of this person's earlier work in IMS is touched.` });
    else if (res.status === "last-super-admin") setNotice({ tone: "error", text: "This is the last Super admin of IMS. Authorise another Super admin first, then withdraw this one." });
    else if (res.status === "not-authorised") setNotice({ tone: "warn", text: "This person is no longer on the list." });
    else setNotice({ tone: "error", text: "You are not allowed to do this." });
    setWithdrawing(null);
    setReason(null);
    setHistory(null);
    void refreshPeople();
  }

  // ---- authorised people (who may use this page) ----
  async function grant(ticket: string, confirmNonExecutive = false) {
    const r = await guard(() => call({ op: "grant", ticket, confirmNonExecutive, password }));
    if (!r || !alive.current) return;
    if (!r.ok) return fail(r);
    const res = r.body.result as Json;
    setAsking(null);
    setPassword("");
    if (res.status === "ok") {
      setNotice({ tone: "ok", text: "Authorised. From now on this person can authorise and withdraw the admins and super admins of IMS." });
      setDelFound(null);
      setDelWho("");
      setHistory(null);
      void refreshDelegates();
    } else if (res.status === "already") setNotice({ tone: "ok", text: "This person is already authorised." });
    else setNotice({ tone: "error", text: String(res.reason ?? "This person cannot be authorised.") });
  }
  async function confirmRevoke() {
    if (!revoking) return;
    const r = await guard(() => call({ op: "revoke", ticket: revoking.ticket, password }));
    if (!r || !alive.current) return;
    if (!r.ok) return fail(r);
    setPassword("");
    setNotice({ tone: "ok", text: `The authority of ${revoking.name} is withdrawn.` });
    setRevoking(null);
    setHistory(null);
    void refreshDelegates();
  }

  const tabs: Array<{ id: Tab; label: string; icon: React.ReactNode; show: boolean }> = [
    { id: "authorise", label: "Authorise", icon: <UserPlus className="h-4 w-4" aria-hidden="true" />, show: true },
    { id: "withdraw", label: "Withdraw", icon: <UserMinus className="h-4 w-4" aria-hidden="true" />, show: true },
    { id: "people", label: "Authorised people", icon: <Users className="h-4 w-4" aria-hidden="true" />, show: isHod },
    { id: "history", label: "Recent changes", icon: <History className="h-4 w-4" aria-hidden="true" />, show: true },
  ];
  const goTab = (t: Tab) => { setTab(t); setNotice(null); setAsking(null); setWithdrawing(null); setReason(null); setRevoking(null); };

  return (
    <ImsAccessShell>
      <Header authority={open.role} name={open.name} />
      <ImsAccessTabs tabs={tabs} tab={tab} onTab={goTab} />
      {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}

      {tab !== "history" && (
        <div className="min-w-[12rem]" data-ims-access-password="true">
          <IconField id="ims-access-password" label="Your password (asked again for every change)" icon={<Lock className="h-[1.125rem] w-[1.125rem]" aria-hidden="true" />}>
            <input id="ims-access-password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Type it before you press a button that changes something" className={FIELD} />
          </IconField>
        </div>
      )}

      {tab === "authorise" && (
        <AuthoriseCard>
          <p className="text-sm font-bold text-slate-800">Authorise a person to use IMS</p>
          <fieldset className="space-y-1.5">
            <legend className="text-xs font-semibold text-slate-700">As</legend>
            <SlideTrack className="flex flex-wrap gap-2" pillClassName="rounded-2xl border border-teal-400 bg-teal-50 shadow-xs">
              {((isHod ? ["admin", "sys_admin"] : ["admin"]) as readonly ImsRole[]).map((r) => (
                <label key={r} data-slide-item {...(imsRole === r ? { "data-active": "" } : {})} className={`inline-flex cursor-pointer items-center gap-2 rounded-2xl border px-4 py-2 text-sm font-semibold ${imsRole === r ? "border-transparent text-teal-800" : "border-slate-200 bg-white text-slate-700 hover:border-teal-300"}`}>
                  <input type="radio" name="ims-access-role" value={r} checked={imsRole === r} onChange={() => setImsRole(r)} className="accent-teal-600" />
                  {IMS_ROLE_LABEL[r]}
                </label>
              ))}
            </SlideTrack>
          </fieldset>
          <div className="flex flex-wrap items-end gap-2">
            <div className="min-w-[12rem] flex-1">
              <IconField id="ims-access-who" label="Name or ticket number" icon={<Users className="h-[1.125rem] w-[1.125rem]" aria-hidden="true" />}>
                <input id="ims-access-who" type="text" value={who} onChange={(e) => setWho(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); if (who.trim()) void search(who.trim(), setFound); } }} placeholder="For example Rakesh Ojha or 498880" autoComplete="off" className={FIELD} />
              </IconField>
            </div>
            <button type="button" className={SECONDARY} disabled={busy || !who.trim()} onClick={() => void search(who.trim(), setFound)}>Find</button>
          </div>
          <p className="text-xs text-slate-500">A Super admin also sees and handles the system incidents; an Admin handles the general ones. {isHod ? "" : "Only the HOD of C&IT can give the Super admin right. "} The person must have an intranet sign-in. IMS reads the list on every request, so this works at once.</p>
          {found && (found.length === 0 ? (
            /^\d{6}$/.test(who.trim()) ? <p className="text-sm font-semibold text-rose-700">No employee has this ticket number.</p> : <p className="text-sm text-slate-600">No employee found with this name or ticket number. Type the full name as in the directory.</p>
          ) : (
            <ul className="space-y-2">
              {found.map((p) => {
                const has = roleOfTicket(p.ticket);
                const same = has === imsRole;
                return (
                  <PersonRow key={p.ticket} name={p.name} action={<button type="button" className={PRIMARY} disabled={busy || same || !password} onClick={() => void authorise(p)} aria-label={`${has && !same ? "Change" : "Authorise"} ${p.name}`}>{same ? "Already " + IMS_ROLE_LABEL[imsRole] : has ? `Change to ${IMS_ROLE_LABEL[imsRole]}` : "Authorise"}</button>}>
                    ({p.ticket}) · {[p.designation, p.department].filter(Boolean).join(", ")}{has && <RoleChip role={has} />}
                  </PersonRow>
                );
              })}
            </ul>
          ))}
        </AuthoriseCard>
      )}

      {tab === "withdraw" && (
        <div className="space-y-3">
          <p className="flex items-center gap-2 text-sm font-bold text-slate-800"><ShieldCheck className="h-4 w-4 text-teal-600" aria-hidden="true" />Who may use IMS as an admin or a super admin</p>
          {people === null ? (
            <LoadingMessage compact label="Loading" />
          ) : people.length === 0 ? (
            <p className="text-sm text-slate-600">Nobody is authorised yet. Use Authorise to add the first person.</p>
          ) : (
            <ul className="space-y-2">
              {people.map((p) => (
                <PersonRow key={p.ticket} name={p.name} action={<button type="button" className={SECONDARY} disabled={busy || (p.imsRole === "sys_admin" && !isHod)} title={p.imsRole === "sys_admin" && !isHod ? "Only the HOD of C&IT can withdraw a Super admin" : undefined} onClick={() => { setWithdrawing(p); setReason(null); setNotice(null); }} aria-label={`Withdraw ${p.name}`}>Withdraw</button>}>
                  ({p.ticket}) · {[p.designation, p.department].filter(Boolean).join(", ")}<RoleChip role={p.imsRole} />
                </PersonRow>
              ))}
            </ul>
          )}
          {withdrawing && (
            <ConfirmCard kind="revoke" ariaLabel="Confirm the withdrawal" icon={<AlertTriangle className="h-5 w-5 shrink-0" aria-hidden="true" />} title={`Withdraw ${withdrawing.name} (${withdrawing.ticket}) as ${IMS_ROLE_LABEL[withdrawing.imsRole]} of IMS?`}>
              <p>He or she can no longer use IMS as {withdrawing.imsRole === "sys_admin" ? "a super admin" : "an admin"}, at once, even if signed in. Nothing is deleted: the earlier work of this person in IMS stays as it is, and the history keeps a record.</p>
              <fieldset className="space-y-1.5">
                <legend className="text-xs font-semibold text-slate-700">Why is the authority withdrawn?</legend>
                <SlideTrack className="flex flex-wrap gap-2" pillClassName="rounded-2xl border border-rose-400 bg-rose-50 shadow-xs">
                  {WITHDRAW_REASONS.map((r) => (
                    <label key={r} data-slide-item {...(reason === r ? { "data-active": "" } : {})} className={`inline-flex cursor-pointer items-center gap-2 rounded-2xl border px-3 py-2 text-sm font-semibold ${reason === r ? "border-transparent text-rose-800" : "border-slate-200 bg-white text-slate-700 hover:border-rose-300"}`}>
                      <input type="radio" name="ims-access-reason" value={r} checked={reason === r} onChange={() => setReason(r)} className="accent-rose-600" />
                      {WITHDRAW_REASON_LABEL[r]}
                    </label>
                  ))}
                </SlideTrack>
              </fieldset>
              <div className="flex gap-2">
                <button type="button" className={DANGER} disabled={busy || !reason || !password} onClick={() => void confirmWithdraw()}>Yes, withdraw it</button>
                <button type="button" className={SECONDARY} disabled={busy} onClick={() => { setWithdrawing(null); setReason(null); }}>No</button>
              </div>
            </ConfirmCard>
          )}
        </div>
      )}

      {tab === "people" && isHod && (
        <div className="space-y-4">
          <div className="space-y-2">
            <p className="flex items-center gap-2 text-sm font-bold text-slate-800"><ShieldCheck className="h-4 w-4 text-teal-600" aria-hidden="true" />Who may authorise people for IMS</p>
            {delegates === null ? (
              <LoadingMessage compact label="Loading" />
            ) : delegates.length === 0 ? (
              <p className="text-sm text-slate-600">Nobody else has been authorised: only you can authorise and withdraw the admins and super admins of IMS.</p>
            ) : (
              <ul className="space-y-2">
                {delegates.map((d) => (
                  <PersonRow key={d.ticket} name={d.name} nonExecutive={d.nonExecutive} action={<button type="button" className={SECONDARY} disabled={busy} onClick={() => { setRevoking(d); setNotice(null); }} aria-label={`Withdraw the authority of ${d.name}`}>Withdraw</button>}>
                    ({d.ticket}) · authorised by {d.grantedByName} on {dayOf(d.grantedAt)}
                  </PersonRow>
                ))}
              </ul>
            )}
            {revoking && (
              <ConfirmCard kind="revoke" ariaLabel="Confirm the withdrawal" icon={<AlertTriangle className="h-5 w-5 shrink-0" aria-hidden="true" />} title={`Withdraw the authority of ${revoking.name} (${revoking.ticket})?`}>
                <p>He or she can no longer authorise or withdraw the admins and super admins of IMS. What was already done stays in the history.</p>
                <div className="flex gap-2">
                  <button type="button" className={DANGER} disabled={busy || !password} onClick={() => void confirmRevoke()}>Yes, withdraw it</button>
                  <button type="button" className={SECONDARY} disabled={busy} onClick={() => setRevoking(null)}>No</button>
                </div>
              </ConfirmCard>
            )}
          </div>
          <AuthoriseCard>
            <p className="text-sm font-bold text-slate-800">Authorise</p>
            <div className="flex flex-wrap items-end gap-2">
              <div className="min-w-[12rem] flex-1">
                <IconField id="ims-access-delegate-who" label="Name or ticket number" icon={<Users className="h-[1.125rem] w-[1.125rem]" aria-hidden="true" />}>
                  <input id="ims-access-delegate-who" type="text" value={delWho} onChange={(e) => setDelWho(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); if (delWho.trim()) void search(delWho.trim(), setDelFound); } }} placeholder="For example Rakesh Ojha or 498880" autoComplete="off" className={FIELD} />
                </IconField>
              </div>
              <button type="button" className={SECONDARY} disabled={busy || !delWho.trim()} onClick={() => void search(delWho.trim(), setDelFound)}>Find</button>
            </div>
            <p className="text-xs text-slate-500">An executive (a six-digit ticket number that starts with 4) is authorised at once; a non-executive, found by his ticket number, only after you confirm.</p>
            {delFound && (delFound.length === 0 ? (
              <p className="text-sm text-slate-600">No employee found with this name or ticket number. Type the full name as in the directory.</p>
            ) : (
              <ul className="space-y-2">
                {delFound.map((p) => (
                  <PersonRow key={p.ticket} name={p.name} nonExecutive={p.nonExecutive} below={p.nonExecutive && asking === p.ticket ? <NonExecutiveAsk name={p.name} ticket={p.ticket} busy={busy} onYes={() => void grant(p.ticket, true)} onNo={() => setAsking(null)} /> : undefined} action={<button type="button" className={PRIMARY} disabled={busy || !password} onClick={() => (p.nonExecutive ? setAsking(p.ticket) : void grant(p.ticket))} aria-label={`Authorise ${p.name}`}>Authorise</button>}>
                    ({p.ticket}) · {[p.designation, p.department].filter(Boolean).join(", ")}
                  </PersonRow>
                ))}
              </ul>
            ))}
          </AuthoriseCard>
        </div>
      )}

      {tab === "history" && (history === null ? <LoadingMessage compact label="Loading" /> : <ImsAccessHistoryList history={history} />)}
    </ImsAccessShell>
  );
}
