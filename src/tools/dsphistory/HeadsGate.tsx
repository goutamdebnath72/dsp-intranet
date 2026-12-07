// src/tools/dsphistory/HeadsGate.tsx
//
// THE DOOR OF THE TAB "HEADS OF DSP": a signed-in reader gets the tab with every portrait; a visitor first gets the plain sentence that the portraits are for signed-in people and the app's Sign in button (SignInNotice); the moment the
// sign-in succeeds the tab appears by itself, and its portraits load (they are asked for only then). While the session is still being checked nothing is drawn but a short line, so a signed-in reader never sees the notice flash.
// The rule is src/lib/mdPortraits/gate.ts; the pieces are the app's own (useVerifiedSession, useSignInWindow, SignInNotice).
"use client";

import React from "react";
import { LockKeyhole } from "lucide-react";
import { SignInNotice } from "@/components/SignInNotice";
import { useVerifiedSession } from "@/components/SessionGuard";
import { useSignInWindow } from "@/hooks/useSignInWindow";
import { HEADS_SIGN_IN_NOTE, HEADS_SIGN_IN_TEXT, HEADS_SIGN_IN_TITLE, headsGate } from "@/lib/mdPortraits/gate";
import { HeadsTab } from "./HeadsTab";

export function HeadsGateView({ gate, onSignIn }: { gate: ReturnType<typeof headsGate>; onSignIn?: () => void }) {
  if (gate === "open") return <HeadsTab />;
  return (
    <div role="tabpanel" id="dsphistory-panel-heads" aria-labelledby="dsphistory-tabs" data-heads-gate={gate} className="rounded-3xl border border-rose-100 bg-rose-50/60 px-5 py-6">
      {gate === "checking" ? (
        <p className="text-sm font-semibold text-slate-500">Checking your sign-in…</p>
      ) : (
        <>
          <p className="flex items-center gap-2 text-base font-extrabold text-slate-900"><LockKeyhole size={18} className="text-rose-700" aria-hidden="true" />{HEADS_SIGN_IN_TITLE}</p>
          <p className="mt-1 text-sm text-slate-700">{HEADS_SIGN_IN_TEXT}</p>
          {onSignIn && <SignInNotice onSignIn={onSignIn} note={HEADS_SIGN_IN_NOTE} />}
        </>
      )}
    </div>
  );
}

export function HeadsGate() {
  const { status } = useVerifiedSession();
  const { openModal } = useSignInWindow();
  return <HeadsGateView gate={headsGate(status)} onSignIn={openModal} />;
}
