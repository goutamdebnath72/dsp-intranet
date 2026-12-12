"use client";

// src/components/StepUpGate.tsx
//
// This app's use of the shared door (dsp-shared/StepUpDoor): the endpoint and the words, in one place. <StepUpGate scope="admin"> around a management page means the page is not drawn, and sends no request, until a one-time code has been typed;
// the SERVER refuses every request without the pass anyway (src/lib/stepUp/runtime.ts).
import React from "react";
import { StepUpDoor } from "dsp-shared/StepUpDoor";

const WORDS = {
  admin: { sendText: "These pages change what everyone in the plant sees or may do. A one-time code is sent to you first.", keptMinutes: 15 },
} as const;

export function StepUpGate({ scope, children, initialGate }: { scope: keyof typeof WORDS; children: React.ReactNode; initialGate?: "checking" | "needed" | "open" }) {
  const w = WORDS[scope];
  return (
    <StepUpDoor endpoint="/api/step-up" scope={scope} sendText={w.sendText} keptMinutes={w.keptMinutes} initialGate={initialGate}>
      {children}
    </StepUpDoor>
  );
}
