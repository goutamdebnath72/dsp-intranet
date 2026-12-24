"use client";

// src/components/PaxAdminPanel.tsx
//
// THE PAX DIRECTORY EDITOR (step 64a; my request, 31 Oct 2026). It opens in the answer area of the search bar when the HOD of C&IT (or an executive he has authorised) types that he wants to add, change or
// delete a PAX number, or to authorise or withdraw an executive. Three inputs: Department, Location, PAX number. Nothing is protected by what this panel hides: the SERVER decides who may do what (src/lib/pax/admin/api.ts)
// and checks every rule again. The panel only tells the person early, and asks the questions I wanted when an entry clashes with a saved one:
// "do you want to edit the existing line, or have you made a mistake?".
//
// THIS FILE holds the state and the requests, and every rule of what happens when. THE LOOK (the teal frame, the underline tabs, the three-node rail, the telephone-line plate, the action bar, the dialogs, the lists)
// is in PaxAdminUi.tsx and decides nothing (step 67a; my instruction of 1 Nov 2026: "implement it, keeping all the logic intact"). It re-exports what it has always exported.
//
// I use plain text only (React escapes it) and no <form> tag: the search modal already holds a text area, and forms must not nest. Enter in a field does the same as the button.

import React, { useCallback, useEffect, useRef, useState } from "react";
import { DateTime } from "luxon";
import { IST } from "dsp-shared/dates";
import { useSessionName } from "@/hooks/useSessionName";
import { AlertTriangle, History, Pencil, PhoneOff, Plus, ShieldCheck, Trash2, Users } from "lucide-react";
import type { Acknowledge, PaxAdminOpen, PaxAuditView, PaxConflict, PaxDelegateView, PaxEntryView, PaxLastChange, PaxWithdrawnView } from "@/lib/pax/admin/types";
import { describeLine } from "@/lib/pax/admin/conflicts";
import { placeName } from "@/lib/pax/display";
import { TypedConfirm } from "./facility/TypedConfirm";
import { NonExecutiveAsk } from "./facility/NonExecutive";
import { tellImsPaxChanged } from "@/lib/pax/admin/tellIms";
import { cleanInput, validateEntry, type FieldErrors } from "@/lib/pax/admin/validate";
import { AuthoriseCard, ChangingBanner, ConfirmCard, CONFIRM_INPUT, ConflictView, DANGER, EntryFormView, EntryList, FIELD, HistoryList, IconField, Notice, PRIMARY, PaxAdminHeader, PaxShell, PaxTabs, PersonRow, SECONDARY, SearchBar, LineAboutToGo, StaleCard, rebaseEntry, theirEntryChanges, wordOfField, type FormValues } from "./PaxAdminUi";
import { LoadingMessage } from "@/components/tools/LoadingMessage";

// I re-export these because the tests and the rest of the app have always imported them from this file
export { ConflictView, EntryFormView, EntryList, HistoryList, PaxAdminHeader, conflictText } from "./PaxAdminUi";
export type { FormValues } from "./PaxAdminUi";

type Tab = "add" | "modify" | "delete" | "people" | "history";

// ---------------------------------------------------------------------------------------------------------------------------------
// the panel
// ---------------------------------------------------------------------------------------------------------------------------------

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
/** A request that is not answered in this time ends with a message: I never want a form to stay greyed (busy) for ever. */
const REQUEST_TIMEOUT_MS = 20_000;

async function call(payload: Json): Promise<{ ok: boolean; status: number; body: Json }> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), REQUEST_TIMEOUT_MS);
  try {
    const res = await fetch("/api/pax/admin", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload), credentials: "same-origin", signal: ctl.signal });
    let body: Json = {};
    try {
      body = await res.json();
    } catch {
      body = {};
    }
    if (res.ok && (payload.op === "add" || payload.op === "modify" || payload.op === "delete")) tellImsPaxChanged(); // saved: the IMS tab that sent me here drops its card
    return { ok: res.ok, status: res.status, body };
  } catch {
    return { ok: false, status: 0, body: { error: "The network did not answer. Please try again." } };
  } finally {
    clearTimeout(timer);
  }
}

const emptyForm = (p?: PaxAdminOpen["prefill"]): FormValues => ({ department: p?.department ?? "", location: p?.location ?? "", number: p?.number ?? "" });
/** The small line under a name in the list of people: where the right comes from. */
function sourceText(d: PaxDelegateView): string {
  const by = d.grantedAt ? `authorised by ${d.grantedByName} on ${DateTime.fromISO(d.grantedAt).setZone(IST).setLocale("en-IN").toLocaleString({ dateStyle: "medium" })}` : "";
  if (d.source === "ims") return "IMS administrator (by default)";
  if (d.source === "both") return `${by}; also an IMS administrator`;
  return by;
}

const tabFor = (op: PaxAdminOpen["op"]): Tab => (op === "modify" ? "modify" : op === "delete" ? "delete" : op === "delegate" ? "people" : "add");

/** Set to true and the change form saves only when the PAX NUMBER has been changed (my rule of 31 Oct 2026); set to false and it saves when the department, the location or the number has been changed (23 Nov 2026) */
const CHANGE_NEEDS_NEW_NUMBER = false;

export function PaxAdminPanel({ open, initialDepartments }: { open: PaxAdminOpen; /** Here I pass the departments to choose from when they are known already (the tests do this: they draw the panel once and run no request) */ initialDepartments?: string[] }) {
  const isHod = open.role === "hod";
  const [tab, setTab] = useState<Tab>(tabFor(open.op));
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ tone: "ok" | "warn" | "error"; text: string } | null>(null);

  // THE DEPARTMENTS TO CHOOSE FROM (my rule, 23 Nov 2026): the department of a line is picked from the departments the directory holds, never typed. null = still loading; the server refuses any other name as well.
  const [departments, setDepartments] = useState<string[] | null>(initialDepartments ?? null);
  const inList = (name: string, own?: string) => {
    const t = cleanInput({ department: name, location: "", number: "" }).department.toLowerCase();
    return !!t && (!!departments?.some((d) => d.toLowerCase() === t) || (own !== undefined && t === own.trim().toLowerCase())); // A line saved before my rule may keep its own department
  };
  /** I build the list for the change form from the plant's departments, plus the department the line already has (when it is not one of them) so that the box can show it */
  const listFor = (own: string | undefined): string[] | null => (departments && own && !departments.some((d) => d.toLowerCase() === own.trim().toLowerCase()) ? [own, ...departments] : departments);

  // add
  const [addForm, setAddForm] = useState<FormValues>(emptyForm(open.prefill));
  const [addErrors, setAddErrors] = useState<FieldErrors>({});
  const [addConflict, setAddConflict] = useState<{ conflicts: PaxConflict[]; acknowledgeable: Acknowledge[]; entry: FormValues } | null>(null);

  // modify / delete
  const [query, setQuery] = useState(open.prefill?.query ?? open.prefill?.number ?? "");
  const [entries, setEntries] = useState<PaxEntryView[]>([]);
  const [listed, setListed] = useState(false);
  const [editing, setEditing] = useState<PaxEntryView | null>(null);
  // TWO PEOPLE AT ONCE (step 67b): I set this when a save is refused because somebody else changed the line first (it holds the line as it is now, and who changed it last); the card lets the person choose
  const [stale, setStale] = useState<{ current: PaxEntryView; last: PaxLastChange | null } | null>(null);
  const [editForm, setEditForm] = useState<FormValues>(emptyForm());
  const [editErrors, setEditErrors] = useState<FieldErrors>({});
  const [editConflict, setEditConflict] = useState<{ conflicts: PaxConflict[]; acknowledgeable: Acknowledge[]; entry: FormValues } | null>(null);
  const [deleting, setDeleting] = useState<PaxEntryView | null>(null);
  // I tie what has been typed to confirm a deletion to ONE line as it stood (its id and version): another line, or the same line changed by somebody, starts with an empty box
  const [typed, setTyped] = useState<{ forKey: string; value: string }>({ forKey: "", value: "" });
  const deleteKey = deleting ? `${deleting.id}:${deleting.version ?? ""}` : "";
  const confirmNumber = typed.forKey === deleteKey ? typed.value : "";

  // Who is signed in (the server's answer; the name comes from the people directory)
  // The name is already known (step 67b): it travelled with the answer that opened the editor (the people directory's name, the one the history records), or else it is in the sign-in cookie's session. The header has it on
  // the first paint and I make NO request for it. Only when neither has it do I ask for it (below). It is only shown: nothing is decided on it.
  const sessionName = useSessionName();
  const initialName = (typeof open.name === "string" && open.name.trim()) || sessionName || null;
  const [me, setMe] = useState<string | null>(initialName);

  // people and history
  const [delegates, setDelegates] = useState<PaxDelegateView[] | null>(null);
  const [withdrawn, setWithdrawn] = useState<PaxWithdrawnView[]>([]);
  const [who, setWho] = useState("");
  const [found, setFound] = useState<Array<{ ticket: string; name: string; designation: string; department: string; nonExecutive?: boolean }> | null>(null);
  const [asking, setAsking] = useState<string | null>(null); // Holds the ticket of a NON-EXECUTIVE the HOD is being asked to confirm
  const [revoking, setRevoking] = useState<PaxDelegateView | null>(null);
  const [history, setHistory] = useState<PaxAuditView[] | null>(null);

  const alive = useRef(true);
  // React's StrictMode (npm run dev) mounts, unmounts and mounts again, so I switch the flag ON again at every mount: otherwise every answer would be thrown away and the button would stay greyed for ever
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);
  useEffect(() => {
    if (initialName) return; // The name came with the answer, so there is nothing to ask
    void (async () => {
      const r = await call({ op: "me" });
      if (alive.current && r.ok && typeof r.body.name === "string" && r.body.name.trim()) setMe(r.body.name.trim());
    })();
  }, [initialName]);
  useEffect(() => {
    if (initialDepartments) return;
    void (async () => {
      const r = await call({ op: "departments" });
      if (!alive.current) return;
      const list = r.ok && Array.isArray(r.body.departments) ? (r.body.departments as string[]) : [];
      setDepartments(list);
      // A department that came with the request (typed words) counts only if it is one of the list; otherwise I start the box empty and the person chooses
      setAddForm((f) => {
        const hit = list.find((d) => d.toLowerCase() === f.department.trim().toLowerCase());
        return f.department && !hit ? { ...f, department: "" } : hit ? { ...f, department: hit } : f;
      });
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const guard = useCallback(async <T,>(fn: () => Promise<T>, keepNotice = false): Promise<T | undefined> => {
    setBusy(true);
    if (!keepNotice) setNotice(null); // I do not let a reload that follows an action wipe the message that action has just set
    try {
      return await fn();
    } finally {
      if (alive.current) setBusy(false);
    }
  }, []);
  const fail = (r: { status: number; body: Json }) =>
    setNotice({ tone: "error", text: r.status === 401 ? "Please sign in again." : r.status === 403 ? String(r.body.error ?? "You are not allowed to do this.") : String(r.body.error ?? "Something went wrong. Please try again.") });

  // ---- the list (modify and delete) ----
  const loadEntries = useCallback(async (q: string, keepNotice = false) => {
    const r = await guard(() => call({ op: "list", q }), keepNotice);
    if (!r || !alive.current) return;
    if (!r.ok) return fail(r);
    setEntries((r.body.entries as PaxEntryView[]) ?? []);
    setListed(true);
  }, [guard]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if ((tab === "modify" || tab === "delete") && !listed) void loadEntries(query);
  }, [tab]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (tab === "people" && isHod && delegates === null) void refreshDelegates();
    if (tab === "history" && history === null) void refreshHistory();
  }, [tab]); // eslint-disable-line react-hooks/exhaustive-deps

  async function refreshDelegates() {
    const r = await guard(() => call({ op: "delegates" }), true);
    if (r && alive.current) {
      if (!r.ok) return fail(r);
      setDelegates((r.body.delegates as PaxDelegateView[]) ?? []);
      setWithdrawn((r.body.withdrawn as PaxWithdrawnView[]) ?? []);
    }
  }
  async function refreshHistory() {
    const r = await guard(() => call({ op: "audit" }), true);
    if (r && alive.current) r.ok ? setHistory((r.body.history as PaxAuditView[]) ?? []) : fail(r);
  }

  // ---- add ----
  /** The add form saves only when its required inputs are there (the department and a PAX number of exactly 5 digits starting with 4; the location is optional). My rule (31 Oct 2026): the button stays off until then, and says what is missing. */
  const addValid = validateEntry(addForm);
  const addDeptOk = inList(addForm.department);
  const addHint = !addDeptOk ? "Choose the department from the list." : addValid.ok ? undefined : (addValid.errors.department ?? addValid.errors.number ?? addValid.errors.location);

  async function submitAdd(ack: Acknowledge[] = []) {
    const v = validateEntry(addForm);
    if (!v.ok) return setAddErrors(v.errors);
    if (!inList(addForm.department)) return setAddErrors({ department: "Choose the department from the list." });
    setAddErrors({});
    const r = await guard(() => call({ op: "add", ...v.value, acknowledge: ack }));
    if (!r || !alive.current) return;
    if (!r.ok) return fail(r);
    const res = r.body.result as Json;
    if (res.status === "ok") {
      setAddConflict(null);
      setNotice({ tone: "ok", text: `Saved: ${describeLine(res.entry as PaxEntryView)}. The search shows it from now on.` });
      setAddForm(emptyForm());
      setListed(false);
      setHistory(null);
    } else if (res.status === "conflict") {
      setAddConflict({ conflicts: res.conflicts as PaxConflict[], acknowledgeable: res.acknowledgeable as Acknowledge[], entry: v.value });
    } else if (res.status === "invalid") {
      setAddErrors(res.errors as FieldErrors);
    } else if (res.status === "forbidden") {
      setNotice({ tone: "error", text: "You are not allowed to change the PAX directory." });
    }
  }

  // ---- modify ----
  function startEdit(line: PaxEntryView) {
    setEditing(line);
    setStale(null);
    setEditForm({ department: line.department, location: line.location, number: line.number });
    setEditErrors({});
    setEditConflict(null);
    setAddConflict(null);
    setDeleting(null);
    setNotice(null);
    setTab("modify");
  }
  /**
   * The change form saves when something has been changed (the department, the location or the number) and the whole line is valid. The server already accepted any such change; only this button refused it unless the NUMBER had been changed (my rule, 31 Oct 2026),
   *  which blocked a change of department or location alone (raised by me, 23 Nov 2026). The old rule is one constant away: CHANGE_NEEDS_NEW_NUMBER = true.
   */
  const editClean = cleanInput(editForm);
  const editValid = validateEntry(editForm);
  const editNumberChanged = editing !== null && editClean.number !== editing.number;
  const editChanged = editing !== null && (editNumberChanged || editClean.department !== editing.department || editClean.location !== editing.location);
  const canSaveEdit = editing !== null && (CHANGE_NEEDS_NEW_NUMBER ? editNumberChanged : editChanged) && editValid.ok;
  const editHint = !editing || canSaveEdit
    ? undefined
    : !(CHANGE_NEEDS_NEW_NUMBER ? editNumberChanged : editChanged)
      ? CHANGE_NEEDS_NEW_NUMBER
        ? "To save, change the PAX number to a different number: exactly 5 digits, starting with 4."
        : "To save, change the department, the location or the PAX number."
      : editValid.ok
        ? undefined
        : editValid.errors.number ?? editValid.errors.department ?? editValid.errors.location;

  async function submitEdit(ack: Acknowledge[] = []) {
    if (!editing || !canSaveEdit) return;
    const v = validateEntry(editForm);
    if (!v.ok) return setEditErrors(v.errors);
    setEditErrors({});
    const r = await guard(() => call({ op: "modify", id: editing.id, ...v.value, acknowledge: ack, version: editing.version }));
    if (!r || !alive.current) return;
    if (!r.ok) return fail(r);
    const res = r.body.result as Json;
    if (res.status === "ok") {
      setEditConflict(null);
      setNotice({ tone: "ok", text: `Changed: ${describeLine(res.entry as PaxEntryView)}.` });
      setEditing(null);
      setListed(false);
      setHistory(null);
      void loadEntries(query, true);
    } else if (res.status === "conflict") {
      setEditConflict({ conflicts: res.conflicts as PaxConflict[], acknowledgeable: res.acknowledgeable as Acknowledge[], entry: v.value });
    } else if (res.status === "stale") {
      setEditConflict(null);
      setStale({ current: res.current as PaxEntryView, last: (res.last ?? null) as PaxLastChange | null });
    } else if (res.status === "unchanged") {
      setNotice({ tone: "ok", text: "Nothing was changed: the line is as it was." });
    } else if (res.status === "missing") {
      setNotice({ tone: "error", text: "This line no longer exists (somebody may have deleted it)." });
      setEditing(null);
      void loadEntries(query, true);
    } else if (res.status === "invalid") {
      setEditErrors(res.errors as FieldErrors);
    }
  }

  // I offer two ways on after "somebody else changed this line": take their version, or keep my edits on top of it (a three-way merge: only what I changed is mine)
  function takeTheirs() {
    if (!stale) return;
    setEditing(stale.current);
    setEditForm({ department: stale.current.department, location: stale.current.location, number: stale.current.number });
    setEditErrors({}); setEditConflict(null); setStale(null);
    setNotice({ tone: "ok", text: "Their version is loaded. Your edits were dropped." });
  }
  function keepMine() {
    if (!stale || !editing) return;
    const asForm = (l: PaxEntryView): FormValues => ({ department: l.department, location: l.location, number: l.number });
    const r = rebaseEntry(asForm(editing), editForm, asForm(stale.current));
    setEditing(stale.current); setEditForm(r.values); setEditErrors({}); setEditConflict(null); setStale(null);
    setNotice(r.overlaps.length
      ? { tone: "warn", text: `Your edits are now on top of their version. You both changed ${r.overlaps.map(wordOfField).join(", ")}: your value is kept; please check it.` }
      : { tone: "ok", text: "Your edits are now on top of their version. Check the form, then save." });
  }

  // ---- delete ----
  async function confirmDelete() {
    if (!deleting) return;
    const r = await guard(() => call({ op: "delete", id: deleting.id, version: deleting.version, confirmNumber: confirmNumber.trim() }));
    if (!r || !alive.current) return;
    if (!r.ok) return fail(r);
    const res = r.body.result as Json;
    if (res.status === "stale") {
      // The line was changed after the person opened it, so nothing was deleted: he is shown the line as it is now and confirms again
      const last = res.last as PaxLastChange | null;
      setDeleting(res.current as PaxEntryView);
      setNotice({ tone: "warn", text: `${describeLine(res.current as PaxEntryView)} was changed${last ? ` by ${last.actorName} (${last.actorTicket})` : ""} after you opened it. It is shown below as it is now: look again, then confirm.` });
      return;
    }
    if (res.status === "invalid") setNotice({ tone: "error", text: String(((res.errors ?? {}) as Json).number ?? "The PAX number typed does not match this line.") });
    else if (res.status === "ok") setNotice({ tone: "ok", text: `Deleted: ${describeLine(res.entry as PaxEntryView)}. The history keeps a record.` });
    else if (res.status === "missing") setNotice({ tone: "error", text: "This line no longer exists." });
    setDeleting(null);
    setHistory(null);
    void loadEntries(query, true);
  }

  // ---- people ----
  async function searchPeople() {
    setAsking(null);
    const r = await guard(() => call({ op: "find-executive", q: who }));
    if (!r || !alive.current) return;
    if (!r.ok) return fail(r);
    setFound((r.body.executives as typeof found) ?? []);
  }
  async function grant(ticket: string, confirmNonExecutive = false) {
    const r = await guard(() => call({ op: "grant", ticket, confirmNonExecutive }));
    if (!r || !alive.current) return;
    if (!r.ok) return fail(r);
    const res = r.body.result as Json;
    setAsking(null);
    if (res.status === "ok") {
      setNotice({ tone: "ok", text: confirmNonExecutive ? "Authorised. From now on this employee (a non-executive) can add, change and delete PAX numbers." : "Authorised. From now on this executive can add, change and delete PAX numbers." });
      setFound(null);
      setWho("");
      setHistory(null);
      void refreshDelegates();
    } else if (res.status === "already") setNotice({ tone: "ok", text: "This person is already authorised." });
    else if (res.status === "invalid" || res.status === "needs-confirmation") setNotice({ tone: "error", text: String(res.reason ?? "This person cannot be authorised.") });
  }
  async function giveBack(p: PaxWithdrawnView) {
    const r = await guard(() => call({ op: "restore", ticket: p.ticket }));
    if (!r || !alive.current) return;
    if (!r.ok) return fail(r);
    setNotice({ tone: "ok", text: `${p.name} may change PAX numbers again.` });
    setHistory(null);
    void refreshDelegates();
  }
  async function confirmRevoke() {
    if (!revoking) return;
    const r = await guard(() => call({ op: "revoke", ticket: revoking.ticket }));
    if (!r || !alive.current) return;
    if (!r.ok) return fail(r);
    setNotice({ tone: "ok", text: `The authority of ${revoking.name} is withdrawn.` });
    setRevoking(null);
    setHistory(null);
    void refreshDelegates();
  }


  const tabs: Array<{ id: Tab; label: string; icon: React.ReactNode; show: boolean }> = [
    { id: "add", label: "Add", icon: <Plus className="h-4 w-4" aria-hidden="true" />, show: true },
    { id: "modify", label: "Modify", icon: <Pencil className="h-4 w-4" aria-hidden="true" />, show: true },
    { id: "delete", label: "Delete", icon: <Trash2 className="h-4 w-4" aria-hidden="true" />, show: true },
    { id: "people", label: "Authorised people", icon: <Users className="h-4 w-4" aria-hidden="true" />, show: isHod },
    { id: "history", label: "Recent changes", icon: <History className="h-4 w-4" aria-hidden="true" />, show: true },
  ];

  const searchBox = <SearchBar id="pax-admin-search" label="Find a saved line" value={query} placeholder="Department, location or number" busy={busy} onChange={setQuery} onSearch={() => void loadEntries(query)} />;

  return (
    <PaxShell>
      <PaxAdminHeader authority={open.role} name={me} />

      <PaxTabs tabs={tabs} tab={tab} onTab={(id) => { setTab(id); setNotice(null); }} />

      {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}

      {tab === "add" && (
        <div className="space-y-4">
          <p className="text-sm text-slate-600">Choose the department, type the location and the new PAX number. Every entry is checked against what is saved.</p>
          <EntryFormView idPrefix="pax-add" values={addForm} errors={addErrors} busy={busy} submitLabel="Check and save" submitDisabled={!addValid.ok || !addDeptOk} submitHint={addHint} departments={departments} onChange={(v) => { setAddForm(v); setAddConflict(null); }} onSubmit={() => void submitAdd()}>
            {addConflict && (
              <ConflictView
                conflicts={addConflict.conflicts}
                acknowledgeable={addConflict.acknowledgeable}
                entry={addConflict.entry}
                busy={busy}
                onEdit={startEdit}
                onFix={() => { setAddConflict(null); document.getElementById("pax-add-number")?.focus(); }}
                onAcknowledge={(a) => void submitAdd([a])}
              />
            )}
          </EntryFormView>
        </div>
      )}

      {tab === "modify" && (
        <div className="space-y-4">
          {editing ? (
            <>
              <ChangingBanner line={editing} />
              {stale && <StaleCard who={stale.last ? { name: stale.last.actorName, ticket: stale.last.actorTicket, at: stale.last.at } : null} changes={theirEntryChanges(editing, stale.current)} busy={busy} onTheirs={takeTheirs} onMine={keepMine} />}
              <EntryFormView idPrefix="pax-edit" values={editForm} errors={editErrors} busy={busy} submitLabel="Check and save the change" submitDisabled={!canSaveEdit || !!stale || !inList(editForm.department, editing?.department)} departments={listFor(editing?.department)} submitHint={stale ? "Somebody else changed this line: choose one of the two buttons above first." : editHint} editing onChange={(v) => { setEditForm(v); setEditConflict(null); }} onSubmit={() => void submitEdit()} onCancel={() => { setEditing(null); setEditConflict(null); setStale(null); }}>
                {editConflict && (
                  <ConflictView
                    conflicts={editConflict.conflicts}
                    acknowledgeable={editConflict.acknowledgeable}
                    entry={editConflict.entry}
                    busy={busy}
                    onEdit={startEdit}
                    onFix={() => { setEditConflict(null); document.getElementById("pax-edit-number")?.focus(); }}
                    onAcknowledge={(a) => void submitEdit([a])}
                  />
                )}
              </EntryFormView>
            </>
          ) : (
            <>
              {searchBox}
              {listed && <EntryList entries={entries} actionLabel="Modify" actionClass={SECONDARY} busy={busy} onPick={startEdit} />}
            </>
          )}
        </div>
      )}

      {tab === "delete" && (
        <div className="space-y-4">
          {searchBox}
          {listed && <EntryList entries={entries} actionLabel="Delete" actionClass={DANGER} busy={busy} onPick={(e) => { setDeleting(e); setTyped({ forKey: "", value: "" }); setNotice(null); }} />}
          {deleting && (
            <ConfirmCard kind="delete" ariaLabel="Confirm the deletion" icon={<PhoneOff className="h-5 w-5 shrink-0" aria-hidden="true" />} title={`Delete ${placeName(deleting)}?`}>
              <LineAboutToGo entry={deleting} hideNumber />
              <p>The line leaves the PAX directory at once. The history keeps a record of what it was and who deleted it.</p>
              <TypedConfirm id="pax-confirm" label="Type the PAX number to confirm" value={confirmNumber} onChange={(v) => setTyped({ forKey: deleteKey, value: v })} className={CONFIRM_INPUT} inputMode="numeric" maxLength={6} mark={{ name: "data-pax-field", value: "confirm" }} />
              <div className="flex gap-2">
                <button type="button" data-pax-delete-go="true" className={DANGER} disabled={busy || confirmNumber.trim() !== deleting.number} onClick={() => void confirmDelete()}>Yes, delete it</button>
                <button type="button" className={SECONDARY} disabled={busy} onClick={() => { setDeleting(null); setTyped({ forKey: "", value: "" }); }}>No, keep it</button>
              </div>
            </ConfirmCard>
          )}
        </div>
      )}

      {tab === "people" && isHod && (
        <div className="space-y-4">
          <div className="space-y-2">
            <p className="flex items-center gap-2 text-sm font-bold text-slate-800"><ShieldCheck className="h-4 w-4 text-teal-600" aria-hidden="true" />Who may change PAX numbers</p>
            <p className="text-xs text-slate-500">Every admin and super admin of the Incident Management System may change PAX numbers until you withdraw it from them. Executives you authorise below may too.</p>
            {delegates === null ? (
              <LoadingMessage compact label="Loading" />
            ) : delegates.length === 0 ? (
              <p className="text-sm text-slate-600">Nobody else may change the PAX directory: only you.</p>
            ) : (
              <ul className="space-y-2">
                {delegates.map((d) => (
                  <PersonRow key={d.ticket} name={d.name} nonExecutive={d.nonExecutive} action={<button type="button" className={SECONDARY} disabled={busy} onClick={() => { setRevoking(d); setNotice(null); }} aria-label={`Withdraw the authority of ${d.name}`}>Withdraw</button>}>
                    ({d.ticket}) · {sourceText(d)}
                  </PersonRow>
                ))}
              </ul>
            )}
            {withdrawn.length > 0 && (
              <div className="space-y-2 pt-2">
                <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Withdrawn: IMS administrators who may not change PAX numbers</p>
                <ul className="space-y-2">
                  {withdrawn.map((p) => (
                    <PersonRow key={p.ticket} name={p.name} action={<button type="button" className={SECONDARY} disabled={busy} onClick={() => void giveBack(p)} aria-label={`Give back the right of ${p.name}`}>Give back</button>}>
                      ({p.ticket}) · withdrawn by {p.withdrawnByName} on {DateTime.fromISO(p.withdrawnAt).setZone(IST).setLocale("en-IN").toLocaleString({ dateStyle: "medium" })}
                    </PersonRow>
                  ))}
                </ul>
              </div>
            )}
            {revoking && (
              <ConfirmCard kind="revoke" ariaLabel="Confirm the withdrawal" icon={<AlertTriangle className="h-5 w-5 shrink-0" aria-hidden="true" />} title={`Withdraw the authority of ${revoking.name} (${revoking.ticket})?`}>
                <p>He or she can no longer add, change or delete PAX numbers. {revoking.source !== "authorised" && "An IMS administrator stays an IMS administrator: only this right is withdrawn, and you can give it back here. "}What was already done stays in the history.</p>
                <div className="flex gap-2">
                  <button type="button" className={DANGER} disabled={busy} onClick={() => void confirmRevoke()}>Yes, withdraw it</button>
                  <button type="button" className={SECONDARY} disabled={busy} onClick={() => setRevoking(null)}>No</button>
                </div>
              </ConfirmCard>
            )}
          </div>
          <AuthoriseCard>
            <p className="text-sm font-bold text-slate-800">Authorise</p>
            <div className="flex flex-wrap items-end gap-2">
              <div className="min-w-[12rem] flex-1">
                <IconField id="pax-admin-who" label="Name or ticket number" icon={<Users className="h-[1.125rem] w-[1.125rem]" aria-hidden="true" />}>
                  <input id="pax-admin-who" type="text" value={who} onChange={(e) => setWho(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void searchPeople(); } }} placeholder="For example Rakesh Ojha or 412345" autoComplete="off" className={FIELD} />
                </IconField>
              </div>
              <button type="button" className={SECONDARY} disabled={busy || !who.trim()} onClick={() => void searchPeople()}>Find</button>
            </div>
            <p className="text-xs text-slate-500">An executive (a six-digit ticket number that starts with 4) is authorised at once; a non-executive, found by his ticket number, only after you confirm.</p>
            {found && (found.length === 0 ? (
              /^\d{6}$/.test(who.trim()) ? <p data-pax-no-ticket="true" className="text-sm font-semibold text-rose-700">No employee has this ticket number.</p> : <p className="text-sm text-slate-600">No executive found with this name or ticket number. Type the full name as in the directory.</p>
            ) : (
              <ul className="space-y-2">
                {found.map((p) => (
                  <PersonRow key={p.ticket} name={p.name} nonExecutive={p.nonExecutive} below={p.nonExecutive && asking === p.ticket ? <NonExecutiveAsk name={p.name} ticket={p.ticket} busy={busy} onYes={() => void grant(p.ticket, true)} onNo={() => setAsking(null)} /> : undefined} action={<button type="button" className={PRIMARY} disabled={busy} onClick={() => (p.nonExecutive ? setAsking(p.ticket) : void grant(p.ticket))} aria-label={`Authorise ${p.name}`}>Authorise</button>}>
                    ({p.ticket}) · {[p.designation, p.department].filter(Boolean).join(", ")}
                  </PersonRow>
                ))}
              </ul>
            ))}
          </AuthoriseCard>
        </div>
      )}

      {tab === "history" && (history === null ? <LoadingMessage compact label="Loading" /> : <HistoryList history={history} />)}
    </PaxShell>
  );
}
