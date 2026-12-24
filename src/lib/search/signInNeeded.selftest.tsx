// Run (from the project root): npx tsx --tsconfig tsconfig.selftest.json src/lib/search/signInNeeded.selftest.tsx
// One rule for every answer that needs a sign-in: the Sign in button for a visitor who is not signed in, the question answered by itself after the sign-in, and no button for a person who is signed in and may not have it.
import React from "react";
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { LOOKUP_KINDS_NEEDING_SIGN_IN, NUMBER_LOOKUP_SENTENCES, SHOW_MORE_NOTE, SHOW_MORE_SIGN_IN, SIGN_IN_BUTTON, SIGN_IN_NOTE, isExecutiveTicket, lookupNeedsSignIn, needsSignIn, numberLookupSignIn, showsSignInNotice, signInAnswer } from "./signInNeeded";
import { readLookupReply } from "./lookupReply";
import { SignInAnswer, SignInNotice } from "@/components/SignInNotice";
import { answerCugPattern } from "@/lib/contact/cugPattern";
import { answerPaxAdmin } from "@/lib/pax/admin/omnibar";
import { answerEmployeeAdmin } from "@/lib/employees/admin/omnibar";
import { answerHolidayAdmin } from "@/lib/holidays/admin/omnibar";
import { answerCircularAdmin } from "@/lib/circulars/admin/omnibar";
import { answerAnnouncementAdmin } from "@/lib/announcements/admin/omnibar";
import { answerAccessLogAdmin } from "@/lib/accessLog/admin/omnibar";
import { answerManagementHub } from "@/lib/facility/hub";
import { answerDates } from "@/lib/peopleEvents/datesLookup";

let pass = 0, fail = 0;
const ok = (name: string, c: boolean, d = "") => { if (c) pass++; else { fail++; console.log("FAIL", name, d); } };
const flag = (a: unknown) => !!(a as { signInNeeded?: boolean } | null)?.signInNeeded;
const none = {} as never; // a visitor who is not signed in reaches no database: these deps must never be used

(async () => {
  ok("an executive's ticket is six digits starting with 4, and the PAX code uses this one definition", isExecutiveTicket("400123") && isExecutiveTicket(" 400123 ") && !isExecutiveTicket("512345") && !isExecutiveTicket("4001234") && !isExecutiveTicket(null) && /export \{ isExecutiveTicket \}/.test(readFileSync("src/lib/pax/people.ts", "utf8")));
  ok("a sign-in answer keeps its text and is marked; needsSignIn keeps the card it is given", signInAnswer("x only.").answer === "x only." && flag(signInAnswer("x")) && flag(needsSignIn({ kind: "count", answer: "a", hospital: { title: "t" } as never })) && (needsSignIn({ kind: "count", answer: "a", hospital: { title: "t" } as never }) as { hospital?: unknown }).hospital !== undefined);

  // every restricted answer, asked by a visitor who is NOT signed in, carries the mark
  const asked: Array<[string, unknown]> = [
    ["the digits of CUG numbers", await answerCugPattern("executives whose cug mobile number starts with 943479", null, none)],
    ["the PAX directory manager", await answerPaxAdmin("pax directory management", null, none)],
    ["the employee manager", await answerEmployeeAdmin("employee management", null, none)],
    ["the holiday manager", await answerHolidayAdmin("holiday management", null, none)],
    ["the circular manager", await answerCircularAdmin("circular management", null, none)],
    ["the announcement manager", await answerAnnouncementAdmin("announcement management", null, none)],
    ["the contact access log", await answerAccessLogAdmin("contact access log management", null, none)],
    ["the management page", await answerManagementHub("management", null, none)],
  ];
  for (const [what, a] of asked) ok(`${what}: a visitor who is not signed in gets an answer marked signInNeeded (the Sign in button, and the answer by itself after the sign-in)`, a !== null && flag(a), JSON.stringify(a)?.slice(0, 120));

  // signed in and not allowed: the sentence, no button
  const cug = await answerCugPattern("executives whose cug mobile number starts with 943479", "512345", none);
  ok("signed in but not an executive: the sentence, and NO Sign in button", cug !== null && !flag(cug));
  const pax = await answerPaxAdmin("pax directory management", "512345", { authority: async () => null } as never);
  ok("signed in without authority: 'Not allowed', and NO Sign in button", pax !== null && !flag(pax) && /Only the HOD/.test(pax.answer));

  // the bar's rule
  ok("the bar draws the notice only for a visitor who is definitely signed out, never while the session is being checked or when signed in, and not under the management card (it has a button of its own)", showsSignInNotice({ signInNeeded: true }, "unauthenticated") && !showsSignInNotice({ signInNeeded: true }, "loading") && !showsSignInNotice({ signInNeeded: true }, "authenticated") && !showsSignInNotice({ signInNeeded: true, managementGate: {} }, "unauthenticated") && !showsSignInNotice({}, "unauthenticated") && !showsSignInNotice(null, "unauthenticated"));
  const html = renderToStaticMarkup(<SignInNotice onSignIn={() => {}} />);
  ok("the notice is a Sign in button and the promise that the question is answered by itself", /<button[^>]*data-sign-in-button/.test(html) && html.includes(SIGN_IN_BUTTON) && html.includes(SIGN_IN_NOTE) && /by itself/.test(SIGN_IN_NOTE));

  // wiring: the bar uses the notice, and the question is asked again by itself because the search address carries the sign-in
  const bar = readFileSync("src/components/OmnibarModal.tsx", "utf8"), hook = readFileSync("src/hooks/useOmniSearch.ts", "utf8");
  ok("the search bar draws the shared notice with the sign-in window as its button, for every answer", /showsSignInNotice\(analytics, authStatus\) && <SignInNotice onSignIn=\{openModal\} \/>/.test(bar));
  ok("the search address carries the sign-in (ticket), so the same question is asked again by itself after the sign-in (nothing to retype)", /\$\{ticketNo \? `&ticket=\$\{ticketNo\}` : ""\}/.test(hook));
  ok("no answerer keeps its own 'Please sign in' sentence without the mark", ["pax", "employees", "circulars", "announcements", "accessLog", "holidays"].every((d) => /needsSignIn\(message\(/.test(readFileSync(`src/lib/${d}/admin/omnibar.ts`, "utf8"))) && /needsSignIn\(message\("Please sign in"/.test(readFileSync("src/lib/peopleEvents/datesLookup.ts", "utf8")));

  // a person looked up by a number that needs a sign-in (CUG / mobile, last four digits, SAIL P.No.)
  ok("the number lookups that need a sign-in are the P.No., the mobile number and its last four digits; a ticket and a name do not", ["sailpno", "mobile", "cug4"].every((k) => lookupNeedsSignIn(k as never)) && !lookupNeedsSignIn("ticket" as never) && !lookupNeedsSignIn("name" as never) && LOOKUP_KINDS_NEEDING_SIGN_IN.length === 3);
  ok("every such lookup has its own sentence, and the reply is an empty list marked signInNeeded", LOOKUP_KINDS_NEEDING_SIGN_IN.every((k) => { const r = numberLookupSignIn(k); return r.signInNeeded === true && r.results.length === 0 && r.answer === NUMBER_LOOKUP_SENTENCES[k] && /signed-in users only/.test(r.answer); }));
  const j = (status: number, body: unknown) => ({ ok: status >= 200 && status < 300, status, json: async () => body });
  const got = await readLookupReply(j(401, numberLookupSignIn("mobile")));
  ok("the bar reads the 401 of a number lookup as 'sign in', not as 'nothing found'", got.signIn === NUMBER_LOOKUP_SENTENCES.mobile && got.results.length === 0);
  ok("the people found come back unchanged, with no sentence", (await readLookupReply(j(200, { results: [{ a: 1 }] }))).results.length === 1 && (await readLookupReply(j(200, { results: [] }))).signIn === null);
  ok("a bare 401, an error, or a broken body is plain 'nothing', never a sign-in sentence and never a throw", (await readLookupReply(j(401, { results: [] }))).signIn === null && (await readLookupReply(j(500, { signInNeeded: true, answer: "x" }))).signIn === null && (await readLookupReply({ ok: false, status: 401, json: async () => { throw new Error("bad"); } })).signIn === null);
  const answerHtml = renderToStaticMarkup(<SignInAnswer text={SHOW_MORE_SIGN_IN} note={SHOW_MORE_NOTE} onSignIn={() => {}} />);
  ok("the sign-in answer is the sentence plus the same Sign in button, with its own note", answerHtml.includes(SHOW_MORE_SIGN_IN) && /data-sign-in-button/.test(answerHtml) && answerHtml.includes(SHOW_MORE_NOTE));
  const route = readFileSync("src/app/api/employees/search/route.ts", "utf8");
  ok("the employee search route answers a visitor's number lookup with the shared sentence (401, signInNeeded), not an empty list", /numberLookupSignIn\(kind\)/.test(route) && /lookupNeedsSignIn\(kind\)/.test(route));
  ok("the bar reads both employee lookups with readLookupReply, shows the sentence + Sign in button, and repeats the lookup after the sign-in", (bar.match(/readLookupReply/g) ?? []).length >= 3 && /employeeSignIn && authStatus === "unauthenticated"[^<]*<SignInAnswer/.test(bar) && /\[query, mode, selection\.scope, selection\.facet, authStatus\]/.test(bar));
  ok("'Show more' for a visitor is the same sign-in answer, and loads by itself after the sign-in", /onSignIn: \(\) => \{ moreWanted\.current = true; openModal\(\); \}/.test(bar) && /moreWanted\.current/.test(bar) && /more\.locked\) return <SignInAnswer/.test(readFileSync("src/components/AnswerResult.tsx", "utf8")));

  console.log(`signInNeeded selftest: ${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
