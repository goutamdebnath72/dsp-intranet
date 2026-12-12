/* eslint-disable jsx-a11y/aria-role -- `role` here is the panel's own prop (hod / delegate), not an ARIA role */
// Run (from the project root): npx tsx --tsconfig tsconfig.selftest.json src/components/ImsAccessAdminPanel.selftest.tsx
// The IMS access manager as it is drawn: the header, the tabs each person sees (named like the other management pages), the Authorise form, and the history list.
// The clicks and the requests are not tested here; src/lib/imsAccess/admin/imsAccess.selftest.ts covers the server's rules.

import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ImsAccessAdminPanel } from "./ImsAccessAdminPanel";
import { StepUpGate } from "./StepUpGate";
import { ImsAccessHistoryList, RoleChip } from "./ImsAccessAdminUi";
import type { ImsAccessAuditView } from "@/lib/imsAccess/admin/types";

let pass = 0, fail = 0;
const ok = (name: string, cond: boolean, extra = "") => { if (cond) pass++; else { fail++; console.log(`FAIL ${name} ${extra}`); } };
const h = (el: React.ReactElement) => renderToStaticMarkup(el).replace(/<!-- -->/g, "");
const tabsOf = (html: string) => [...html.matchAll(/role="tab"[^>]*>(?:<svg[\s\S]*?<\/svg>)?([^<]+)</g)].map((m) => m[1]);

const hod = h(<ImsAccessAdminPanel open={{ op: "authorise", role: "hod", ticket: "498301", name: "Mohd Anwar Ullah" }} />);
ok("the header: title, the logged-in name, and the HOD label, in the same order as the PAX editor", /IMS access manager<\/p>[\s\S]*Mohd Anwar Ullah[\s\S]*HOD of C&amp;IT/.test(hod));
ok("the HOD sees four tabs, named like the other management pages: Authorise, Withdraw, Authorised people, Recent changes", tabsOf(hod).join("|") === "Authorise|Withdraw|Authorised people|Recent changes", tabsOf(hod).join("|"));
const del = h(<ImsAccessAdminPanel open={{ op: "authorise", role: "delegate", ticket: "499119" }} />);
ok("a delegate does not see 'Authorised people' (that is the HOD's), and is labelled as an authorised person", tabsOf(del).join("|") === "Authorise|Withdraw|Recent changes" && /Authorised person/.test(del));
ok("the Authorise tab: the two roles (Admin first, chosen), the search box and Find", /name="ims-access-role"[^>]*checked=""[^>]*value="admin"/.test(hod) && /value="sys_admin"/.test(hod) && />Super admin</.test(hod) && /for="ims-access-who"[^>]*>Name or ticket number</.test(hod) && />Find</.test(hod));
const pre = h(<ImsAccessAdminPanel open={{ op: "authorise", role: "hod", ticket: "498301", prefill: { imsRole: "sys_admin" } }} />);
ok("a role named in the typed line is the chosen one", /checked=""[^>]*value="sys_admin"/.test(pre) && !/checked=""[^>]*value="admin"/.test(pre));
const wd = h(<ImsAccessAdminPanel open={{ op: "withdraw", role: "hod", ticket: "498301" }} />);
ok("asking to withdraw opens the Withdraw tab", /aria-selected="true"[^>]*>(?:<svg[\s\S]*?<\/svg>)?Withdraw</.test(wd));
ok("the role chips say Super admin and Admin", /Super admin/.test(h(<RoleChip role="sys_admin" />)) && />Admin</.test(h(<RoleChip role="admin" />)));

// ---- the door: it is the shared step-up door around the panel (dsp-shared/StepUpDoor), tested there; here only that THIS app puts the page behind it ----
const behind = h(<StepUpGate scope="admin" initialGate="needed"><ImsAccessAdminPanel open={{ op: "authorise", role: "hod", ticket: "498301" }} /></StepUpGate>);
ok("behind the door nothing of the tool is drawn: no tabs, no search, no list, no password box; only the glass card with the admin door's words", /Send me a code/.test(behind) && /change what everyone in the plant sees or may do/.test(behind) && !/role="tab"/.test(behind) && !/ims-access-who/.test(behind) && !/ims-access-password/.test(behind));
const passed = h(<StepUpGate scope="admin" initialGate="open"><ImsAccessAdminPanel open={{ op: "authorise", role: "hod", ticket: "498301" }} /></StepUpGate>);
ok("with the pass the tool is drawn and the card is not", /role="tab"/.test(passed) && !/gotp-card/.test(passed));
const hodOpen = h(<ImsAccessAdminPanel open={{ op: "authorise", role: "hod", ticket: "498301" }} />);
const delOpen = h(<ImsAccessAdminPanel open={{ op: "authorise", role: "delegate", ticket: "499119" }} />);
ok("once open, the password box is there for the changes (and a delegate is not offered the Super admin right, the HOD is)", /ims-access-password/.test(hodOpen) && /ims-access-password/.test(delOpen) && /value="sys_admin"/.test(hodOpen) && !/value="sys_admin"/.test(delOpen) && /Only the HOD of C&amp;IT can give the Super admin right/.test(delOpen));
ok("the history tab has no password box (it changes nothing)", !/ims-access-password/.test(h(<ImsAccessAdminPanel open={{ op: "history", role: "hod", ticket: "498301" }} />)));

const line = (o: Partial<ImsAccessAuditView>): ImsAccessAuditView => ({ at: "2026-12-12T05:00:00Z", actorTicket: "498301", actorName: "The HOD", actorRole: "hod", action: "authorise", targetId: null, targetTicket: "412345", targetName: "NEW PERSON", before: null, after: { imsRole: "admin" }, note: "", ...o });
const hist = h(<ImsAccessHistoryList history={[line({}), line({ action: "modify", before: { imsRole: "admin" }, after: { imsRole: "sys_admin" } }), line({ action: "withdraw", before: { imsRole: "sys_admin" }, after: { withdrawn: "retired" }, note: "retired" }), line({ action: "grant", before: null, after: null })]} />);
ok("the history says what was done, with the role: Authorised / Role changed (from to) / Withdrawn / Delegate authorised", /Authorised<[\s\S]*>Admin</.test(hist) && /Role changed[\s\S]*Admin to Super admin/.test(hist) && /Withdrawn[\s\S]*Super admin · Retired/.test(hist) && /Delegate authorised/.test(hist));
ok("an empty history has a plain sentence", /No change has been made from this panel yet/.test(h(<ImsAccessHistoryList history={[]} />)));
ok("text is escaped", /&lt;b&gt;/.test(h(<ImsAccessHistoryList history={[line({ targetName: "<b>x</b>" })]} />)) && !/<b>x<\/b>/.test(h(<ImsAccessHistoryList history={[line({ targetName: "<b>x</b>" })]} />)));

console.log(`ImsAccessAdminPanel selftest: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
