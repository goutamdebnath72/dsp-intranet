"use client";

// src/components/StepUpGate.tsx
//
// This app's use of the shared door (dsp-shared/StepUpDoor): the endpoint and the words, in one place. <StepUpGate scope="admin"> around a management page means the page is not drawn, and sends no request, until a one-time code has been typed;
// the SERVER refuses every request without the pass anyway (src/lib/stepUp/runtime.ts).
import React from "react";
import { StepUpDoor, askStepUpAhead } from "dsp-shared/StepUpDoor";

const WORDS = {
  admin: { sendText: "These pages change what everyone in the plant sees or may do. A one-time code is sent to you first.", keptMinutes: 15 },
} as const;

const ENDPOINT = "/api/step-up";

/** Ask the door's status ahead of the door (dsp-shared/StepUpDoor): for a place that knows the door is about to be needed, so its first look is answered at once. Reads only; it never sends a code. */
export function warmStepUpGate(scope: keyof typeof WORDS): void {
  askStepUpAhead(ENDPOINT, scope);
}

export function StepUpGate({ scope, children, initialGate }: { scope: keyof typeof WORDS; children: React.ReactNode; initialGate?: "checking" | "needed" | "open" }) {
  const w = WORDS[scope];
  return (
    <StepUpDoor endpoint={ENDPOINT} scope={scope} sendText={w.sendText} keptMinutes={w.keptMinutes} initialGate={initialGate}>
      {children}
    </StepUpDoor>
  );
}
