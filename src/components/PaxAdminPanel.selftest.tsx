// Run (from the project root): npx tsx --tsconfig tsconfig.selftest.json src/components/PaxAdminPanel.selftest.tsx
// Step 64a: here I test the PAX directory editor as it is drawn: the three inputs, the questions when an entry clashes with a saved one, the lists, the tabs each person sees, and that all text is escaped.
// The clicks and the requests are not tested here; the server tests cover them: src/lib/pax/admin/*.selftest.ts.

import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ConflictView, EntryFormView, EntryList, HistoryList, PaxAdminHeader, PaxAdminPanel, conflictText } from "./PaxAdminPanel";
import type { PaxConflict, PaxEntryView } from "@/lib/pax/admin/types";

let pass = 0, fail = 0;
const ok = (name: string, cond: boolean, extra = "") => {
  if (cond) pass++;
  else { fail++; console.log(`FAIL ${name} ${extra}`); }
};
const h = (el: React.ReactElement) => renderToStaticMarkup(el);
const noop = () => {};

// ---- the three inputs ----
const form = h(<EntryFormView idPrefix="pax-add" values={{ department: "Stores", location: "", number: "42555" }} errors={{}} busy={false} submitLabel="Check and save" onChange={noop} onSubmit={noop} />);
ok("three labelled inputs: Department, Location, PAX number", /for="pax-add-department"[^>]*>Department</.test(form) && /for="pax-add-location"[^>]*>Location</.test(form) && /for="pax-add-number"[^>]*>PAX number</.test(form) && (form.match(/<input /g) ?? []).length === 3);
ok("the number input allows five characters and a numeric keypad, and says the rule in words", /id="pax-add-number"[^>]*maxLength="5"/.test(form) && /inputMode="numeric"/.test(form) && form.includes("exactly 5 digits and starts with 4"));
ok("the location hint says what an empty location shows (Office)", form.includes("Leave empty if there is none: the table then shows Office."));
ok("what was typed is in the fields", form.includes('value="Stores"') && form.includes('value="42555"'));
ok("NO <form> tag (the search modal holds a text area: forms must not nest)", !/<form/i.test(form));
const bad = h(<EntryFormView idPrefix="pax-add" values={{ department: "", location: "", number: "52555" }} errors={{ department: "Type the department.", number: "A PAX number is exactly 5 digits and starts with 4 (for example 42046)." }} busy={false} submitLabel="Go" onChange={noop} onSubmit={noop} />);
ok("an error replaces the hint, is announced (role alert), and is red", /role="alert"[^>]*>Type the department\./.test(bad) && /text-rose-600/.test(bad) && !bad.includes("For example CISF, Weigh Bridge, Fire Service."), bad.slice(0, 300));
ok("...only the fields that are wrong are marked invalid", (bad.match(/aria-invalid="true"/g) ?? []).length === 2);
const off = h(<EntryFormView idPrefix="pax-edit" values={{ department: "Weigh Bridge", location: "60T", number: "40173" }} errors={{}} busy={false} submitLabel="Check and save the change" submitDisabled={true} submitHint="To save, change the PAX number to a different number: exactly 5 digits, starting with 4." onChange={noop} onSubmit={noop} />);
ok("a form can keep its button OFF (greyed) and says in words what is still needed", /<button[^>]*disabled=""[^>]*>Check and save the change</.test(off) && off.includes('data-submit-hint="true"') && off.includes("To save, change the PAX number to a different number"));
ok("...when the button is on, there is no hint", !h(<EntryFormView idPrefix="pax-edit" values={{ department: "A1", location: "", number: "42046" }} errors={{}} busy={false} submitLabel="Go" submitDisabled={false} submitHint="x" onChange={noop} onSubmit={noop} />).includes("data-submit-hint"));
ok("the add form is unchanged: its button is on when not busy", !/<button[^>]*disabled=""[^>]*>Check and save</.test(form));
ok("a busy form cannot be sent again: the button is disabled", /<button[^>]*disabled=""[^>]*>Check and save</.test(h(<EntryFormView idPrefix="p" values={{ department: "", location: "", number: "" }} errors={{}} busy={true} submitLabel="Check and save" onChange={noop} onSubmit={noop} />)));
ok("all typed text is escaped (a script in a field is text, not markup)", !h(<EntryFormView idPrefix="p" values={{ department: "<img src=x onerror=alert(1)>", location: "", number: "" }} errors={{}} busy={false} submitLabel="Go" onChange={noop} onSubmit={noop} />).includes("<img"));

// ---- the questions when an entry clashes ----
const W60: PaxEntryView = { id: 6, department: "Weigh Bridge", location: "60T", number: "40173" };
const T1: PaxEntryView = { id: 4, department: "CISF", location: "Tumla Gate", number: "40926" };
const T2: PaxEntryView = { id: 5, department: "CISF", location: "Tumla Gate", number: "42043" };
const cn: PaxConflict[] = [{ kind: "same-number", existing: [W60] }];
const c1 = h(<ConflictView conflicts={cn} acknowledgeable={[]} entry={{ department: "Canteen", location: "", number: "40173" }} busy={false} onEdit={noop} onFix={noop} onAcknowledge={noop} />);
ok("a number clash names the line that has it, in the table's words, and says a number belongs to one place", c1.includes("The number 40173 is already assigned to Weigh Bridge - 60T. A PAX number belongs to one place only."));
ok("...asks the owner's question: edit an existing line, or a mistake?", c1.includes("Do you want to edit an existing line, or have you made a mistake?"));
ok("...offers to EDIT that very line, and to correct the entry", c1.includes("Edit Weigh Bridge - 60T (40173)") && c1.includes("I made a mistake: let me correct my entry"));
ok("...a number clash has NO 'add it anyway' button", !c1.includes("another number of this place") && !c1.includes("It is a different place"));
ok("...it is announced (role alert)", c1.includes('role="alert"'));
const cp: PaxConflict[] = [{ kind: "same-place", existing: [T1, T2] }];
const c2 = h(<ConflictView conflicts={cp} acknowledgeable={["second-number"]} entry={{ department: "CISF", location: "Tumla Gate", number: "42777" }} busy={false} onEdit={noop} onFix={noop} onAcknowledge={noop} />);
ok("a same-place clash says the place is saved and lists ALL its numbers (40926 / 42043)", c2.includes("CISF - Tumla Gate is already saved with 40926 / 42043."));
ok("...offers 'another number of this place' (only because it can be true), and an edit button for each saved line", c2.includes("Yes, 42777 is another number of this place") && c2.includes("Edit CISF - Tumla Gate (40926)") && c2.includes("Edit CISF - Tumla Gate (42043)") && !c2.includes("It is a different place"));
const cs: PaxConflict[] = [{ kind: "similar-place", existing: [{ id: 11, department: "Fire Service", location: "", number: "42050" }] }];
const c3 = h(<ConflictView conflicts={cs} acknowledgeable={["different"]} entry={{ department: "Fire Servise", location: "", number: "42888" }} busy={false} onEdit={noop} onFix={noop} onAcknowledge={noop} />);
ok("a similar-place clash says it reads almost like the saved line (an empty location left out), and offers 'a different place'", c3.includes("What you typed reads almost like Fire Service (42050).") && c3.includes("It is a different place: add it") && !c3.includes("another number of this place"));
ok("conflictText for a number on two lines names both", conflictText({ kind: "same-number", existing: [{ id: 4, department: "CISF", location: "Tumla Gate", number: "42043" }, { id: 10, department: "Weigh Bridge", location: "Tumla Gate", number: "42043" }] }, { department: "x", location: "", number: "42043" }).includes("CISF - Tumla Gate; Weigh Bridge - Tumla Gate"));
ok("a line listed twice in two clashes gets ONE edit button", (h(<ConflictView conflicts={[{ kind: "same-number", existing: [W60] }, { kind: "similar-place", existing: [W60] }]} acknowledgeable={[]} entry={{ department: "x", location: "", number: "40173" }} busy={false} onEdit={noop} onFix={noop} onAcknowledge={noop} />).match(/>Edit Weigh Bridge/g) ?? []).length === 1);
ok("the buttons of a busy question are disabled", (h(<ConflictView conflicts={cp} acknowledgeable={["second-number"]} entry={{ department: "CISF", location: "Tumla Gate", number: "42777" }} busy={true} onEdit={noop} onFix={noop} onAcknowledge={noop} />).match(/disabled=""/g) ?? []).length >= 4);
ok("saved text is escaped in a clash message", !h(<ConflictView conflicts={[{ kind: "same-number", existing: [{ id: 1, department: "<b>x</b>", location: "<script>", number: "42000" }] }]} acknowledgeable={[]} entry={{ department: "a", location: "", number: "42000" }} busy={false} onEdit={noop} onFix={noop} onAcknowledge={noop} />).match(/<script>|<b>x<\/b>/));

// ---- the lists ----
const list = h(<EntryList entries={[W60, T1]} actionLabel="Change" actionClass="x" busy={false} onPick={noop} />);
ok("the list shows Department, Location, PAX and a button per line that says which line it is for", list.includes(">Department<") && list.includes(">Location<") && list.includes(">PAX<") && list.includes('aria-label="Change Weigh Bridge - 60T (40173)"') && list.includes("Tumla Gate"));
ok("an empty location is shown as Office", h(<EntryList entries={[{ id: 1, department: "Fire Service", location: "", number: "42050" }]} actionLabel="Change" actionClass="x" busy={false} onPick={noop} />).includes(">Office<"));
ok("no lines: a plain sentence", h(<EntryList entries={[]} actionLabel="Change" actionClass="x" busy={false} onPick={noop} />).includes("No saved line matches."));
ok("a long list is cut with a word about narrowing it", h(<EntryList entries={Array.from({ length: 45 }, (_, i) => ({ id: i + 1, department: `D${i}`, location: "", number: String(40000 + i) }))} actionLabel="Change" actionClass="x" busy={false} onPick={noop} />).includes("5 more: type more of the name or the number to narrow the list."));
const H = (over: Partial<import("@/lib/pax/admin/types").PaxAuditView>): import("@/lib/pax/admin/types").PaxAuditView => ({ at: "2026-10-31T10:00:00.000Z", actorName: "MOHD ANWAR ULLAH", actorTicket: "498301", actorRole: "hod", actorDesignation: "Chief Manager", action: "add", department: "Stores", location: "Main Gate", number: "42555", detail: "", summary: "", ...over });
const hist = h(<HistoryList history={[
  H({}),
  H({ action: "modify", department: "Weigh Bridge", location: "60 Ton", number: "40174", detail: "Weigh Bridge - 60T (40173)", at: "2026-10-31T11:00:00.000Z" }),
  H({ action: "delete", department: "Garage", location: "", number: "42556", actorName: "RAKESH OJHA", actorTicket: "412345", actorRole: "delegate", actorDesignation: "Manager", at: "2026-10-31T12:00:00.000Z" }),
  H({ action: "grant", department: "", location: "", number: "", detail: "RAKESH OJHA (412345)", at: "2026-10-31T13:00:00.000Z" }),
]} />);
ok("the history is a TABLE with these columns: When, What, Department, Location, PAX, Done by", ["When", "What", "Department", "Location", "PAX", "Done by"].every((c) => hist.includes(`>${c}<`)) && hist.includes("<table") && hist.includes('data-pax-history="true"'));
const rowsOf = (html: string) => [...html.matchAll(/<tr[^>]*>(.*?)<\/tr>/gs)].map((m) => [...m[1].matchAll(/<t[dh][^>]*>(.*?)<\/t[dh]>/gs)].map((c) => c[1].replace(/<[^>]+>/g, "").trim()));
ok("an added line: Added, then its department, location and number in their own cells", (() => { const r = rowsOf(hist)[1]; return r[1] === "Added" && r[2] === "Stores" && r[3] === "Main Gate" && r[4] === "42555"; })(), JSON.stringify(rowsOf(hist)[1]));
ok("a changed line shows the NEW line and says what it was", hist.includes(">Changed<") && hist.includes("was Weigh Bridge - 60T (40173)") && hist.includes(">60 Ton<") && hist.includes(">40174<"));
ok("a deleted line shows the line that went; an empty location is shown as Office", hist.includes(">Deleted<") && hist.includes(">Garage<") && hist.includes(">42556<") && />Garage<\/td><td[^>]*>Office<\/td>/.test(hist));
ok("an authorisation has no line: three dashes, and the executive is named under the action", hist.includes(">Authorised<") && hist.includes("RAKESH OJHA (412345)") && (hist.match(/>—</g) ?? []).length === 3);
ok("who did it: the name, the TICKET NUMBER, and the DESIGNATION (with the role)", hist.includes("MOHD ANWAR ULLAH") && hist.includes("(498301)") && hist.includes("Chief Manager · HOD of C&amp;IT") && hist.includes("RAKESH OJHA") && hist.includes("(412345)") && hist.includes("Manager · authorised executive"));
ok("without a post in the directory, only the role is shown (no empty dot)", h(<HistoryList history={[H({ actorDesignation: "" })]} />).includes(">HOD of C&amp;IT<") && !h(<HistoryList history={[H({ actorDesignation: "" })]} />).includes("· HOD"));
ok("history text is escaped", !h(<HistoryList history={[H({ department: "<img src=x onerror=alert(1)>", actorName: "<b>x</b>" })]} />).match(/<img|<b>x/));
ok("an empty history says so", h(<HistoryList history={[]} />).includes("No change has been made from this panel yet."));

// ---- the panel: what each person sees first ----
const hod = h(<PaxAdminPanel open={{ op: "add", role: "hod" }} />);
ok("the HOD sees all five tabs, with the role named", ["Add", "Modify", "Delete", "Authorised people", "Recent changes"].every((t) => hod.includes(t)) && !hod.includes(">Change<") && hod.includes('data-role="hod"') && hod.includes("HOD of C&amp;IT"));
const del = h(<PaxAdminPanel open={{ op: "add", role: "delegate" }} />);
ok("an authorised executive sees NO 'Authorised people' tab, and is named as such", !del.includes("Authorised people") && del.includes("Authorised executive") && del.includes('data-role="delegate"') && del.includes("Recent changes"));
ok("'add' opens the add form first (three inputs)", hod.includes('data-pax-form="pax-add"') && hod.includes("Every entry is checked against what is saved."));
const DEPTS = ["CISF", "Fire Service", "Garage", "Weigh Bridge – 60T"];
ok("the number the HOD typed in the search bar is already in the form, and the department he named is shown as the listed one: 'add pax 42555 for Garage'", (() => { const x = h(<PaxAdminPanel open={{ op: "add", role: "hod", prefill: { number: "42555", department: "garage" } }} initialDepartments={DEPTS} />); return x.includes('value="42555"') && />Garage</.test(x) && !x.includes('value="garage"'); })());
ok("'modify' opens on the search for a saved line, with his words in it", (() => { const x = h(<PaxAdminPanel open={{ op: "modify", role: "hod", prefill: { query: "fire service" } }} />); return x.includes("Find a saved line") && x.includes('value="fire service"') && !x.includes('data-pax-form="pax-add"'); })());
ok("'delete' opens on the same search", h(<PaxAdminPanel open={{ op: "delete", role: "hod" }} />).includes("Find a saved line"));
ok("'delegate' opens the authorised-people tab for the HOD", h(<PaxAdminPanel open={{ op: "delegate", role: "hod" }} />).includes("Who may change PAX numbers") && !h(<PaxAdminPanel open={{ op: "delegate", role: "hod" }} />).includes('data-pax-form="pax-add"'));
ok("a delegate who somehow gets the 'delegate' op still gets no people tab content (the server refuses anyway)", !h(<PaxAdminPanel open={{ op: "delegate", role: "delegate" }} />).includes("Authorise an executive"));
ok("the tabs are a real tab list with the chosen one marked", hod.includes('role="tablist"') && /role="tab" aria-selected="true"[^>]*>[^<]*(<svg[^>]*>.*?<\/svg>)?Add/.test(hod.replace(/\n/g, "")));
ok("all panel text is escaped (a prefill with a tag is text)", !h(<PaxAdminPanel open={{ op: "add", role: "hod", prefill: { department: "<img src=x onerror=alert(1)>" } }} />).includes("<img"));

// ---- the Add tab: "Check and save" stays OFF until the department is typed and the PAX number is valid (my rule, 31 Oct 2026) ----
const addOff = (el: string) => /<button[^>]*disabled=""[^>]*>Check and save</.test(el);
const addPanel = (prefill?: { department?: string; number?: string }) => h(<PaxAdminPanel open={{ op: "add", role: "hod", ...(prefill ? { prefill } : {}) }} initialDepartments={DEPTS} />);
const empty = addPanel();
ok("the Add form starts with the button OFF, and the reason under it: choose the department", addOff(empty) && empty.includes('data-submit-hint="true"') && empty.includes("Choose the department from the list."), empty.slice(0, 200));
const both = addPanel({ department: "garage", number: "42555" });
ok("with a department and a valid number already in the fields (from the sentence typed in the search bar) the button is ON and there is no hint", !addOff(both) && !both.includes('data-submit-hint="true"'));
ok("only a number: still OFF, 'Choose the department from the list.'", addOff(addPanel({ number: "42555" })) && addPanel({ number: "42555" }).includes("Choose the department from the list."));
ok("only a department: still OFF, 'Type the PAX number.'", addOff(addPanel({ department: "garage" })) && addPanel({ department: "garage" }).includes("Type the PAX number."));
ok("the location is NOT required: a department and a number are enough (the form above has no location)", !addOff(both) && both.includes('id="pax-add-location"'));
ok("the Change form keeps its own rule (it is not drawn until a line is chosen, so the Add rule cannot leak into it)", !addPanel().includes("pax-edit-number"));

// ---- the top line: the title, the NAME of the signed-in person, the role: the same gap between the three ----
const head = h(<PaxAdminHeader authority="delegate" name="RAKESH OJHA" />);
ok("the header reads: PAX directory editor, then the person's NAME, then 'Authorised executive' (in this order)", head.indexOf("PAX directory editor") > 0 && head.indexOf("PAX directory editor") < head.indexOf("RAKESH OJHA") && head.indexOf("RAKESH OJHA") < head.indexOf("Authorised executive"), head);
ok("...the three sit in ONE row with ONE gap between them (a single gap class on the row, and no margin or padding classes on the three that would make the gaps unequal)", (head.match(/gap-x-3/g) ?? []).length === 1 && !/\b(?:ml|mr|mx|pl|pr)-\d/.test(head.replace(/rounded-full bg-slate-100 px-2/, "")) && /data-pax-title="true"/.test(head) && /data-pax-actor="true"/.test(head) && /data-role="delegate"/.test(head));
ok("the HOD's header names him before 'HOD of C&IT'", (() => { const x = h(<PaxAdminHeader authority="hod" name="MOHD ANWAR ULLAH" />); return x.indexOf("MOHD ANWAR ULLAH") < x.indexOf("HOD of C&amp;IT") && x.indexOf("PAX directory editor") < x.indexOf("MOHD ANWAR ULLAH"); })());
ok("until the name has arrived: the title and the role only, no empty gap element", (() => { const x = h(<PaxAdminHeader authority="hod" name={null} />); return !x.includes("data-pax-actor") && x.includes("PAX directory editor") && x.includes("HOD of C&amp;IT") && !h(<PaxAdminHeader authority="hod" name="" />).includes("data-pax-actor"); })());
ok("the name is escaped", !h(<PaxAdminHeader authority="hod" name="<img src=x onerror=alert(1)>" />).includes("<img"));
ok("the panel uses this header", hod.includes('data-pax-header="true"') && del.includes('data-pax-header="true"'));

// ---- THE LOOK (step 67a): the teal family; what is drawn, never what is decided ----
import { ChangingBanner, ConfirmCard, DANGER, LineAboutToGo, PersonRow, SECONDARY } from "./PaxAdminUi";
const nodes = (html: string) => [...html.matchAll(/data-pax-node="(\w+)"/g)].map((m) => m[1]);
const F = (values: { department: string; location: string; number: string }, extra: Partial<React.ComponentProps<typeof EntryFormView>> = {}) => h(<EntryFormView idPrefix="pax-add" values={values} errors={{}} busy={false} submitLabel="Check and save" onChange={noop} onSubmit={noop} {...extra} />);
ok("the frame is the teal one, clips its glows with overflow-clip (overflow-hidden would stop the action bar from sticking) and keeps its data mark", /data-pax-admin="true"/.test(hod) && /overflow-clip/.test(hod) && !/overflow-hidden[^"]*"[^>]*data-pax-admin|data-pax-admin[^>]*overflow-hidden/.test(hod) && /from-teal-/.test(hod) && !/bg-blue-600/.test(hod));
ok("the three-node rail follows what is typed: nothing typed = the department is CURRENT, the others wait", JSON.stringify(nodes(F({ department: "", location: "", number: "" }))) === JSON.stringify(["current", "waiting", "waiting"]));
ok("...a department typed: node 1 done, the PAX number is now the current one (the location is optional and never blocks)", JSON.stringify(nodes(F({ department: "Stores", location: "", number: "" }))) === JSON.stringify(["done", "waiting", "current"]));
ok("...a valid number too: nodes 1 and 3 done, the optional location stays open; with a location all three are done", JSON.stringify(nodes(F({ department: "Stores", location: "", number: "42555" }))) === JSON.stringify(["done", "waiting", "done"]) && JSON.stringify(nodes(F({ department: "Stores", location: "Gate", number: "42555" }))) === JSON.stringify(["done", "done", "done"]));
ok("...a number that is not valid (52555, four digits) is NOT counted as done: the look asks the same validation as the server", nodes(F({ department: "Stores", location: "", number: "52555" }))[2] !== "done" && nodes(F({ department: "Stores", location: "", number: "4255" }))[2] !== "done");
ok("the card says 'Complete' only when the entry is right, 'In progress' otherwise", F({ department: "Stores", location: "", number: "42555" }).includes(">Complete<") && F({ department: "Stores", location: "", number: "" }).includes(">In progress<"));
ok("a right field gets a teal tick inside its box, a wrong one a red alert", (() => { const good = F({ department: "Stores", location: "", number: "42555" }); const badF = F({ department: "", location: "", number: "42555" }, { errors: { department: "Type the department." } }); return /text-teal-500/.test(good) && /text-rose-500/.test(badF) && !/text-rose-500/.test(good); })());
ok("the telephone-line plate shows what is typed, and an empty location as Office (the table's own word)", (() => { const x = F({ department: "Weigh Bridge", location: "", number: "48123" }); return /data-pax-plate="true"/.test(x) && x.includes("Weigh Bridge") && x.includes("48123") && />Office</.test(x.slice(x.indexOf("data-pax-plate"), x.indexOf("data-pax-readsas"))) && x.includes("How it will read in the directory"); })());
ok("the plate says 'New line' when adding and 'Editing' when a saved line is changed; an empty plate has placeholders", F({ department: "A1", location: "", number: "" }).includes(">New line<") && F({ department: "A1", location: "", number: "" }, { editing: true }).includes(">Editing<") && F({ department: "", location: "", number: "" }).includes(">Department<") && F({ department: "", location: "", number: "" }).includes("4••••"));
ok("the question asked when an entry clashes sits ABOVE the action bar (the form takes it as its content), and is not there when there is none", (() => { const x = F({ department: "Stores", location: "", number: "42555" }, { children: <ConflictView conflicts={cn} acknowledgeable={[]} entry={{ department: "Canteen", location: "", number: "40173" }} busy={false} onEdit={noop} onFix={noop} onAcknowledge={noop} /> }); return x.indexOf("data-pax-conflict") > 0 && x.indexOf("data-pax-conflict") < x.indexOf("data-pax-actions") && !F({ department: "Stores", location: "", number: "42555" }).includes("data-pax-conflict"); })());
ok("the action bar is sticky, holds the button, the cancel button of a change, and the reason in words with an icon", (() => { const x = F({ department: "", location: "", number: "" }, { submitDisabled: true, submitHint: "Type the department.", onCancel: noop }); return /data-pax-actions="true"/.test(x) && /sticky -bottom-2/.test(x) && /bg-white px-4 py-3 shadow-/.test(x) && !/data-pax-actions="true"[^>]*>[\s\S]{0,0}backdrop-blur/.test(x) && />Cancel</.test(x) && /data-submit-hint="true"[^>]*><svg/.test(x); })());
ok("the tabs are UNDERLINE tabs: the chosen one has the teal bar (the sliding pill of the row, dsp-shared/SlideTrack) and the teal words, the others neither; a delegate has four, the HOD five", (() => { const bars = (html: string) => (html.match(/border-teal-500/g) ?? []).length; return hod.includes("border-teal-500") && (hod.match(/role="tab"/g) ?? []).length === 5 && (del.match(/role="tab"/g) ?? []).length === 4 && /role="tab" aria-selected="true"[^>]*text-teal-700/.test(hod) && bars(hod) >= 1; })());
ok("a list's button is rose when it deletes (the DANGER class) and teal otherwise", (() => { const d = h(<EntryList entries={[W60]} actionLabel="Delete" actionClass={DANGER} busy={false} onPick={noop} />); const c = h(<EntryList entries={[W60]} actionLabel="Change" actionClass={SECONDARY} busy={false} onPick={noop} />); return /bg-rose-600[^"]*"[^>]*aria-label="Delete/.test(d) && !/bg-rose-600/.test(c) && /text-teal-700[^"]*"[^>]*aria-label="Change/.test(c); })());
ok("the number of a line is a teal chip in the lists and in the history; an empty one in the history stays a plain dash", list.includes("font-mono") && hist.includes("font-mono") && !/font-mono[^<]*>—</.test(hist));
ok("the history marks each kind of action with a coloured dot, once (the word is not repeated)", hist.includes("bg-emerald-500") && hist.includes("bg-sky-500") && hist.includes("bg-rose-500") && hist.includes("bg-teal-500") && (hist.match(/>Added</g) ?? []).length === 1);
ok("the delete confirmation: an alert dialog with its name and mark, the line that goes with its number struck through, an empty location as Office", (() => { const x = h(<ConfirmCard kind="delete" ariaLabel="Confirm the deletion" icon={null} title="Delete X?"><LineAboutToGo entry={{ id: 1, department: "Fire Service", location: "", number: "42050" }} /></ConfirmCard>); return /role="alertdialog"/.test(x) && /aria-label="Confirm the deletion"/.test(x) && /data-pax-delete="true"/.test(x) && /line-through[^>]*>42050</.test(x) && x.includes("Fire Service · Office") && x.includes(">Delete X?<"); })());
ok("the withdrawal confirmation carries its own mark (data-pax-revoke), not the delete one", (() => { const x = h(<ConfirmCard kind="revoke" ariaLabel="Confirm the withdrawal" icon={null} title="W"><span /></ConfirmCard>); return /data-pax-revoke="true"/.test(x) && !/data-pax-delete/.test(x); })());
ok("a person in the lists has an avatar with the initials, the name, and the line under it; the 'Changing' banner names the saved line", (() => { const p = h(<ul><PersonRow name="RAKESH OJHA" action={<button type="button">Withdraw</button>}>(412345) · authorised</PersonRow></ul>); return p.includes(">RO<") && p.includes("RAKESH OJHA") && p.includes("(412345) · authorised") && h(<ChangingBanner line={W60} />).includes("Weigh Bridge - 60T (40173)") && h(<ChangingBanner line={W60} />).includes(">WB<"); })());
ok("the look escapes everything it draws (a tag in a name, a department or a saved line is text)", !h(<ChangingBanner line={{ id: 1, department: "<img src=x onerror=alert(1)>", location: "", number: "42000" }} />).includes("<img") && !h(<ul><PersonRow name="<b>x</b>" action={null}>{"<script>"}</PersonRow></ul>).match(/<b>x|<script>/));

// ---- guards on the new split ----
const ui = readFileSync("src/components/PaxAdminUi.tsx", "utf8");
const panelSrc = readFileSync("src/components/PaxAdminPanel.tsx", "utf8");
const codeOf = (t: string) => t.split("\n").filter((l) => !l.trim().startsWith("//") && !l.trim().startsWith("*") && !l.trim().startsWith("/*")).join("\n");
ok("the look file makes NO request and keeps NO state (it draws what it is given)", !/fetch\(|useState|useEffect|useRef/.test(codeOf(ui)));
ok("the look file adds no rule of its own: it asks the same validateEntry, and has no pattern for a PAX number", /validateEntry\(values\)/.test(ui) && !/\/\^4|\\d\{4\}|startsWith\("4"\)/.test(codeOf(ui)));
ok("the panel no longer draws anything of its own with the old blue look (no old class constants)", !/rounded-md bg-blue-600|const FIELD = |const PRIMARY = /.test(panelSrc) && /from "\.\/PaxAdminUi"/.test(panelSrc));
ok("the panel still re-exports what it always exported", /export \{ ConflictView, EntryFormView, EntryList, HistoryList, PaxAdminHeader, conflictText \} from "\.\/PaxAdminUi"/.test(panelSrc) && /export type \{ FormValues \}/.test(panelSrc));
ok("no <form> tag in the code of either file (the search modal holds a text area)", !/<form[\s>]/.test(codeOf(ui)) && !/<form[\s>]/.test(codeOf(panelSrc)));

// ---- THE NAME IS KNOWN BEFORE ANYTHING IS ASKED (step 67b) ----
import { SessionContext } from "next-auth/react";
const withSession = (name: string | null, el: React.ReactElement) => h(<SessionContext.Provider value={{ data: name === null ? null : ({ user: { name }, expires: "2099-01-01" } as never), status: name === null ? "unauthenticated" : "authenticated", update: async () => null } as never}>{el}</SessionContext.Provider>);
const nameSrc = readFileSync("src/components/PaxAdminPanel.tsx", "utf8");
const actorOf = (html: string) => /data-pax-actor="true">([^<]*)</.exec(html)?.[1];
ok("the name that came with the answer that opened the editor is in the header on the FIRST paint (the server-side render, where no request can have been answered yet)", actorOf(h(<PaxAdminPanel open={{ op: "add", role: "hod", name: "MOHD ANWAR ULLAH" }} />)) === "MOHD ANWAR ULLAH");
ok("...in the right place: after the title, before the role label", (() => { const x = h(<PaxAdminPanel open={{ op: "add", role: "hod", name: "MOHD ANWAR ULLAH" }} />); return x.indexOf("PAX directory editor") < x.indexOf("MOHD ANWAR ULLAH") && x.indexOf("MOHD ANWAR ULLAH") < x.indexOf("HOD of C&amp;IT"); })());
ok("with no name in the answer and no session the header has no name yet (it is asked for), and nothing is thrown without a session provider", actorOf(h(<PaxAdminPanel open={{ op: "add", role: "hod" }} />)) === undefined);
ok("with no name in the answer the SIGN-IN COOKIE's session name is used at once (no request)", actorOf(withSession("MOHD ANWAR ULLAH", <PaxAdminPanel open={{ op: "add", role: "hod" }} />)) === "MOHD ANWAR ULLAH");
ok("the name from the answer (the people directory's, the one the history records) wins over the session's", actorOf(withSession("sign-in name", <PaxAdminPanel open={{ op: "add", role: "hod", name: "DIRECTORY NAME" }} />)) === "DIRECTORY NAME");
ok("a blank name in the answer falls back to the session's; a blank session name is no name", actorOf(withSession("SESSION NAME", <PaxAdminPanel open={{ op: "add", role: "hod", name: "   " }} />)) === "SESSION NAME" && actorOf(withSession("   ", <PaxAdminPanel open={{ op: "add", role: "hod" }} />)) === undefined && actorOf(withSession(null, <PaxAdminPanel open={{ op: "add", role: "hod" }} />)) === undefined);
ok("a name is trimmed and escaped (a tag in it is text)", actorOf(h(<PaxAdminPanel open={{ op: "add", role: "hod", name: "  RAKESH OJHA  " }} />)) === "RAKESH OJHA" && !h(<PaxAdminPanel open={{ op: "add", role: "hod", name: "<img src=x onerror=alert(1)>" }} />).includes("<img"));
ok("the editor asks the server for the name ONLY when neither the answer nor the session has it", /if \(initialName\) return; \/\/ The name came with the answer, so there is nothing to ask/.test(nameSrc) && /useState<string \| null>\(initialName\)/.test(nameSrc));

// ---- TWO PEOPLE AT ONCE (step 67b): the card shown when a save is refused because somebody else changed the line first ----
import { Notice, StaleCard, rebaseEntry, theirEntryChanges, wordOfField } from "./PaxAdminUi";
const staleSrc = readFileSync("src/components/PaxAdminPanel.tsx", "utf8");
const WHO = { name: "RAKESH OJHA", ticket: "412345", at: "2026-11-01T10:00:00.000Z" };
const CH = [{ label: "Department", from: "CISF", to: "CISF Gate" }, { label: "Location", from: "Office", to: "Main Gate" }];
const sc = h(<StaleCard who={WHO} changes={CH} busy={false} onTheirs={noop} onMine={noop} />);
ok("the stale card is an alert that says somebody else changed the line, and that nothing of the person's was saved", /role="alert"/.test(sc) && sc.includes("Somebody else changed this line while you were editing it.") && sc.includes("Nothing of yours has been saved.") && /data-pax-stale="true"/.test(sc));
ok("...it says WHO and WHEN (in India time), and lists what they changed as 'it was' and 'it is now'", sc.includes("RAKESH OJHA (412345) saved a change on 1 Nov 2026, 3:30 pm.") && sc.includes('data-pax-stale-changes="true"') && sc.includes(">CISF Gate<") && (sc.match(/<tr[ >]/g) ?? []).length === 3);
ok("...and offers the two ways on, each with its own mark", sc.includes("data-pax-stale-mine") && sc.includes("Keep my edits on top of their version") && sc.includes("data-pax-stale-theirs") && sc.includes("Show their version (drop my edits)") && sc.includes("you cannot put back what they changed"));
ok("without a recorded change the card still says it was changed, without a name; with nothing visibly different it says the line was saved again in the same words", (() => { const a1 = h(<StaleCard who={null} changes={CH} busy={false} onTheirs={noop} onMine={noop} />); const a2 = h(<StaleCard who={WHO} changes={[]} busy={false} onTheirs={noop} onMine={noop} />); return a1.includes("It was changed after you opened it.") && !a1.includes("saved a change on") && a2.includes("The line was saved again in the same words.") && !a2.includes("data-pax-stale-changes"); })());
ok("both buttons are disabled while a request is on its way; everything drawn is escaped", (h(<StaleCard who={WHO} changes={CH} busy={true} onTheirs={noop} onMine={noop} />).match(/disabled=""/g) ?? []).length === 2 && !h(<StaleCard who={{ name: "<img src=x onerror=alert(1)>", ticket: "1", at: WHO.at }} changes={[{ label: "<b>x</b>", from: "<script>", to: "<i>y</i>" }]} busy={false} onTheirs={noop} onMine={noop} />).match(/<img src=x|<script>|<b>x|<i>y/));
ok("a notice can be AMBER (something to look at): its own tone, announced politely", /bg-amber-50/.test(h(<Notice tone="warn">look</Notice>)) && /role="status"/.test(h(<Notice tone="warn">look</Notice>)) && /role="alert"/.test(h(<Notice tone="error">x</Notice>)));
const E0: PaxEntryView = { id: 1, department: "CISF", location: "", number: "42046", version: "v1" };
ok("theirEntryChanges: nothing differs, nothing listed; what the other person changed is listed with the old and the new (an empty location reads Office)", theirEntryChanges(E0, { ...E0, version: "v2" }).length === 0 && JSON.stringify(theirEntryChanges(E0, { ...E0, location: "Main Gate", number: "42047" })) === JSON.stringify([{ label: "Location", from: "Office", to: "Main Gate" }, { label: "PAX number", from: "42046", to: "42047" }]));
const BF = { department: "CISF", location: "", number: "42046" };
const mg = (mine: Partial<typeof BF>, theirs: Partial<typeof BF>) => rebaseEntry(BF, { ...BF, ...mine }, { ...BF, ...theirs });
ok("rebaseEntry: the person changed the NUMBER, the other the DEPARTMENT: both are in the result, and nothing the person did not touch is put back", (() => { const r = mg({ number: "42050" }, { department: "CISF Gate", location: "Main Gate" }); return r.values.number === "42050" && r.values.department === "CISF Gate" && r.values.location === "Main Gate" && r.kept.join() === "number" && r.overlaps.length === 0; })());
ok("rebaseEntry: a field BOTH changed to different values keeps the person's value and is an overlap; both changing it to the same value is not; changing nothing gives exactly their version", mg({ number: "42050" }, { number: "42051" }).values.number === "42050" && mg({ number: "42050" }, { number: "42051" }).overlaps.join() === "number" && mg({ number: "42050" }, { number: "42050" }).overlaps.length === 0 && mg({}, { department: "X1", number: "42099" }).values.department === "X1" && mg({}, { number: "42099" }).kept.length === 0);
ok("every field has its word for the message that names an overlap", wordOfField("department") === "Department" && wordOfField("location") === "Location" && wordOfField("number") === "PAX number");
ok("the panel sends the VERSION the person saw with every change and every delete, and handles the 'stale' answer of each", /version: editing\.version/.test(staleSrc) && /version: deleting\.version/.test(staleSrc) && /res\.status === "stale"\) \{\s*setEditConflict\(null\);\s*setStale\(/.test(staleSrc) && /if \(res\.status === "stale"\) \{[^}]*setDeleting\(res\.current as PaxEntryView\)/s.test(staleSrc));
ok("the save button waits (and says why) while the card is shown; the two ways on are the three-way merge and the replacement; choosing another line or cancelling clears the card", /submitDisabled=\{!canSaveEdit \|\| !!stale \|\| !inList\(editForm\.department, editing\?\.department\)\}/.test(staleSrc) && /choose one of the two buttons above first/.test(staleSrc) && /rebaseEntry\(asForm\(editing\), editForm, asForm\(stale\.current\)\)/.test(staleSrc) && /function takeTheirs\(\)/.test(staleSrc) && /setEditing\(line\);\s*setStale\(null\)/.test(staleSrc) && /setEditing\(null\); setEditConflict\(null\); setStale\(null\)/.test(staleSrc));

// ---- guards for the two ways a form can hang (the tests above draw on the server, where effects never run; the clicks are covered by the sandbox run described in STATUS) ----
import { readFileSync } from "node:fs";
const src = readFileSync("src/components/PaxAdminPanel.tsx", "utf8");
ok("the 'still mounted' flag is switched ON again at every mount (React's StrictMode, used by npm run dev, mounts, unmounts and mounts again: without this every answer is thrown away and the button stays greyed)", /useEffect\(\(\) => \{\s*alive\.current = true;\s*return \(\) => \{ alive\.current = false; \};\s*\}, \[\]\);/.test(src) && !/useEffect\(\(\) => \(\) => \{ alive\.current = false; \}, \[\]\)/.test(src));
ok("a request that is not answered ends: the call is aborted after a time limit and the timer is cleared", /AbortController/.test(src) && /REQUEST_TIMEOUT_MS = 20_000/.test(src) && /signal: ctl\.signal/.test(src) && /clearTimeout\(timer\)/.test(src));
ok("a missing-table reply (503) shows the server's own sentence on screen, not a generic one", /String\(r\.body\.error \?\? "Something went wrong/.test(src));

// ---- STEP 69a: the typed confirmation of a deletion ----
const E69: PaxEntryView = { id: 5, department: "Stores", location: "Main Gate", number: "42555", version: "v9" };
ok("the line about to go shows its number normally, and with hideNumber shows only dots (the number appears nowhere)", h(<LineAboutToGo entry={E69} />).includes("42555") && !h(<LineAboutToGo entry={E69} hideNumber />).includes("42555") && h(<LineAboutToGo entry={E69} hideNumber />).includes("•••••") && h(<LineAboutToGo entry={E69} hideNumber />).includes("Stores · Main Gate"));
const delSrc69 = readFileSync("src/components/PaxAdminPanel.tsx", "utf8");
ok("the PAX delete card: the title is the place without the number, the number is hidden on the card, and the typed box is the shared TypedConfirm", /title=\{`Delete \$\{placeName\(deleting\)\}\?`\}/.test(delSrc69) && /<LineAboutToGo entry=\{deleting\} hideNumber \/>/.test(delSrc69) && /<TypedConfirm id="pax-confirm" label="Type the PAX number to confirm"/.test(delSrc69) && /mark=\{\{ name: "data-pax-field", value: "confirm" \}\}/.test(delSrc69));
ok("the button waits for the right number, and the number typed goes to the server", /disabled=\{busy \|\| confirmNumber\.trim\(\) !== deleting\.number\}/.test(delSrc69) && /confirmNumber: confirmNumber\.trim\(\)/.test(delSrc69));
ok("what was typed belongs to one line as it stood: another line, or the same line changed by somebody, starts with an empty box (and 'No' and choosing a line clear it)", /const deleteKey = deleting \? `\$\{deleting\.id\}:\$\{deleting\.version \?\? ""\}` : ""/.test(delSrc69) && /typed\.forKey === deleteKey \? typed\.value : ""/.test(delSrc69) && /setTyped\(\{ forKey: "", value: "" \}\)/.test(delSrc69));
ok("a refusal for a wrong number is shown as an error with the server's sentence", /res\.status === "invalid"\) setNotice\(\{ tone: "error"/.test(delSrc69));

// ---- STEP 69b ----
ok("the PAX tab and the list button are called MODIFY too (the two tools read alike)", /\{ id: "modify", label: "Modify",/.test(readFileSync("src/components/PaxAdminPanel.tsx", "utf8")) && /actionLabel="Modify" actionClass=\{SECONDARY\} busy=\{busy\} onPick=\{startEdit\}/.test(readFileSync("src/components/PaxAdminPanel.tsx", "utf8")));

// ---- the department is a list to choose from, not a box to type in (my rule, 23 Nov 2026) ----
{
  const withList = F({ department: "garage", location: "", number: "" }, { departments: ["CISF", "Garage"] });
  ok("with a list the department is a dropdown button (the listed spelling shown), and there is NO text box for it", /data-pax-department-select/.test(withList) && />Garage</.test(withList) && !/<input[^>]*id="pax-add-department"/.test(withList) && /aria-haspopup="listbox"|role="combobox"|aria-expanded/.test(withList));
  const loading = F({ department: "", location: "", number: "" }, { departments: null });
  ok("while the list is on its way the dropdown says so, and is still not a text box", /Loading the departments/.test(loading) && !/<input[^>]*id="pax-add-department"/.test(loading));
  const none = F({ department: "", location: "", number: "" }, { departments: [] });
  ok("an empty list says there is nothing to choose from", /No department to choose from/.test(none));
  ok("without a list (the old callers) the department stays a text box", /<input[^>]*id="pax-add-department"/.test(F({ department: "x", location: "", number: "" })));
  const src2 = readFileSync("src/components/PaxAdminPanel.tsx", "utf8");
  ok("the panel asks the server for the departments once, hands them to both forms, empties a department that came with the request unless it is listed, and keeps the button off for a department that is not listed", /call\(\{ op: "departments" \}\)/.test(src2) && /departments=\{departments\}/.test(src2) && /departments=\{listFor\(editing\?\.department\)\}/.test(src2) && /const inList = /.test(src2) && /submitDisabled=\{!addValid\.ok \|\| !addDeptOk\}/.test(src2) && /f\.department && !hit \? \{ \.\.\.f, department: "" \}/.test(src2));
  const store2 = readFileSync("src/lib/pax/admin/store.ts", "utf8");
  ok("the server holds the rule on add AND on change (not only the form), from the plant's register of departments: a name outside the list is refused (a line's own department may stay as it is when only its number changes) as invalid with the department's message, and the listed spelling is what is saved", /pickDepartment\(await loadDepartmentNames\(q\), v\.value\.department\)/.test(store2) && /v\.value\.department === mine\.department \? mine\.department : pickDepartment\(await loadDepartmentNames\(q\), v\.value\.department\)/.test(store2) && /SELECT name FROM public\.sail_department/.test(store2) && (store2.match(/errors: \{ department: DEPARTMENT_CHOICE \}/g) ?? []).length === 2 && /v\.value\.department = dept;/.test(store2));
  ok("the change form keeps a line's own department even when it is not in the plant's list (shown in the box, allowed to stay)", /const listFor = /.test(src2) && /inList\(editForm\.department, editing\?\.department\)/.test(src2) && /departments=\{listFor\(editing\?\.department\)\}/.test(src2));
  const api2 = readFileSync("src/lib/pax/admin/api.ts", "utf8");
  ok("the departments are asked from the server with their own request, answered only to a person who may use the editor (after the authority check)", /"departments", "add"/.test(api2) && api2.indexOf('if (op === "departments")') > api2.indexOf("if (!authority) return reply(403"));
}

// ---- the change form's button: any real change saves (my decision, 23 Nov 2026); the number-only rule of 31 Oct is one constant away ----
{
  const panelSrc = readFileSync("src/components/PaxAdminPanel.tsx", "utf8");
  ok("the change form saves when the department, the location or the number has changed (CHANGE_NEEDS_NEW_NUMBER = false); true brings back the number-only rule of 31 Oct", /const CHANGE_NEEDS_NEW_NUMBER = false;/.test(panelSrc) && /editClean\.department !== editing\.department \|\| editClean\.location !== editing\.location/.test(panelSrc) && /CHANGE_NEEDS_NEW_NUMBER \? editNumberChanged : editChanged\) && editValid\.ok/.test(panelSrc));
  ok("with nothing changed the hint says so in words, and the old number-only hint stays for the old rule", panelSrc.includes("To save, change the department, the location or the PAX number.") && panelSrc.includes("To save, change the PAX number to a different number"));
}

console.log(`PaxAdminPanel selftest: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
