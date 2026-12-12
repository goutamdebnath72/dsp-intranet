// src/lib/security/otp.ts
//
// The one-time code of a PASSWORD CHANGE. The machinery (6 digits, valid 5 minutes, 5 tries, used once, 60 seconds between codes, 3 an hour, kept only as a keyed hash, sent only to the signed-in person's own record) is written ONCE in
// dsp-shared/oneTimeCode for all three apps; here is only what belongs to a password change: its own words.
// Not here: the gateway that really sends an SMS (src/lib/security/otpSender.ts) and the table that keeps the codes (passwordStore.ts).

import { defaultOtpMessage, sendOtp as sendShared, type Destination, type OtpDeps, type SendResult } from "dsp-shared/oneTimeCode";

export * from "dsp-shared/oneTimeCode";

export const otpMessage = (code: string): string => defaultOtpMessage(code).replace("your one-time code", "your DSP Intranet code to change your password");

/** Sends a code for a password change (the words say so unless the caller gives its own). */
export const sendOtp = (d: OtpDeps, ticket: string, dest: Destination): Promise<SendResult> => sendShared({ ...d, message: d.message ?? otpMessage }, ticket, dest);
