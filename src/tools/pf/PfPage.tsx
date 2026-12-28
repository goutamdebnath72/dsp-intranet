// src/tools/pf/PfPage.tsx
//
// THE PROVIDENT FUND PAGE: one page, two tabs: "PF maturity" (the probable PF on the retirement day, PfForm) and "PF loan EMI" (the refundable PF loan, PfLoanForm). I keep both tabs in memory while the page is open, so what was typed
// in one is still there when the other has been looked at.
"use client";

import React, { useId, useState } from "react";
import { PfForm } from "./PfForm";
import { PfLoanForm } from "./PfLoanForm";
import { Pills } from "@/components/tools/Pills";
import type { YMD } from "./pfLoan";

export type PfTab = "maturity" | "loan";
const TABS: Array<{ id: PfTab; label: string }> = [{ id: "maturity", label: "PF maturity" }, { id: "loan", label: "PF loan EMI" }];

/** A line typed in the search bar that is about the loan (emi, loan, instalment, repayment) opens the page on the loan tab; anything else opens the maturity tab. */
export const startTabFor = (query: string | undefined): PfTab => (/\b(?:loans?|emis?|instal+ments?|repay\w*)\b/i.test(query ?? "") ? "loan" : "maturity");

export function PfPage({ start = "maturity", today }: { start?: PfTab; today?: YMD }) {
  const [tab, setTab] = useState<PfTab>(start);
  const uid = useId();
  return (
    <div data-pf-page>
      <div className="mb-4"><Pills label="Provident fund calculators" tabs={TABS.map((t) => ({ id: t.id, text: t.label }))} value={tab} onChange={setTab} gradient="from-emerald-600 to-teal-600 shadow-emerald-500/25" link={(id) => ({ tab: `${uid}-tab-${id}`, panel: `${uid}-panel-${id}` })} /></div>
      <div role="tabpanel" id={`${uid}-panel-maturity`} aria-labelledby={`${uid}-tab-maturity`} hidden={tab !== "maturity"}><PfForm /></div>
      <div role="tabpanel" id={`${uid}-panel-loan`} aria-labelledby={`${uid}-tab-loan`} hidden={tab !== "loan"}><PfLoanForm today={today} /></div>
    </div>
  );
}
