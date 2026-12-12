// src/lib/security/otpSender.ts
//
// The plug for sending a one-time code: written ONCE in dsp-shared/oneTimeCode (the console for a developer's machine, one web address for any SMS gateway, "not set up" otherwise). This file only keeps the names this app already uses.
// To switch a gateway on: put OTP_SMS_URL (and OTP_SMS_AUTH_HEADER if the provider wants a header) in the host's environment, never in a file. For a developer's machine only: PASSWORD_OTP_DEV_ECHO=true prints the code in the server's console.

export { OtpNotConfigured, notConfiguredSender, consoleSender, httpSmsSender, senderFromEnv } from "dsp-shared/oneTimeCode";
