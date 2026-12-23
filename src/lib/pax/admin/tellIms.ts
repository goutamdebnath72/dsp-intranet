// src/lib/pax/admin/tellIms.ts
//
// THE SIGNAL TO IMS (my rule, 2026-12-22): when a change to the PAX directory has been SAVED, the IMS tab that sent the admin here is told, so that its card for this number goes away by itself, without a refresh.
// IMS opens this tab by name without "noopener", so window.opener is that IMS tab. The message holds one word and nothing else (no number, no name, no ticket), so any address may receive it; IMS accepts it only from this intranet's own address.
// Nothing happens when this tab was not opened by IMS (no opener): IMS then finds the change by itself when its tab is looked at again.
export const PAX_SAVED_SIGNAL = "dsp-pax-directory-changed";

export function tellImsPaxChanged(opener: { postMessage(message: unknown, targetOrigin: string): void } | null | undefined = typeof window === "undefined" ? null : window.opener): void {
  try {
    opener?.postMessage({ type: PAX_SAVED_SIGNAL }, "*");
  } catch {
    // a closed or unreachable opener is not an error here: the directory is saved either way
  }
}
