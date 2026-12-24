// src/lib/imsAccess/admin/alert.ts
//
// EVERY CHANGE IS TOLD TO THE HOD'S PHONE (owner asked for the best way, 2026-12-12): one short SMS, to the HOD's own number on record (never to the developer's test number), whenever somebody authorises or withdraws an IMS admin or
// a person who may manage IMS access. A change nobody expected (a hijacked sign-in, a mistake) is then seen within minutes, not found in the history weeks later. The message carries tickets only, no names.
// Best effort: if no gateway is set, or the send fails, the change stands (it is already in the history); the failure is only logged. Returns whether it was sent.

import type { Destination } from "@/lib/security/passwordPolicy";
import type { OtpSender } from "@/lib/security/otp";

export async function tellHod(sender: OtpSender, hod: Destination | null, line: string, log: (m: string) => void = (m) => console.error(m)): Promise<boolean> {
  if (!hod) return false;
  try {
    await sender.send(hod, `${line} If you did not expect this, open the IMS access manager now.`);
    return true;
  } catch (e) {
    log(`[ims-access] The change alert could not be sent: ${e instanceof Error ? e.message : "unknown error"}`);
    return false;
  }
}
