// src/app/layout.tsx

import type { Metadata } from "next";
import "./globals.css";
import AuthProvider from "@/components/AuthProvider";
import { ModalProvider } from "@/context/ModalContext";
import LoginModal from "@/components/LoginModal";
import AppGateModal from "@/components/AppGateModal"; // the door of the ESS and IMS buttons
import { SessionGuard } from "@/components/SessionGuard"; // Import the guard
import AppToaster from "@/components/AppToaster";
import TruncationScroller from "dsp-shared/TruncationScroller"; // every cut-off label rotates on hover or focus, the same way in every app
import ImageGuard from "dsp-shared/ImageGuard"; // no photograph can be saved: I refuse right-click and drag on pictures
import { CONSOLE_BRIDGE_SCRIPT } from "dsp-shared/consoleBridge"; // development only: the browser console goes to .browser-console.log
import { CLIENT_ERROR_SCRIPT } from "@/lib/errorLog/clientReport"; // production only: uncaught browser errors go to the error log

// I now SELF-HOST the fonts from /public/fonts via @font-face in globals.css.
// The --font-poppins / --font-source-sans CSS variables are defined there too,
// so Tailwind (and any var(--font-*) usage) keeps working unchanged. Nothing
// is fetched from Google Fonts anymore.

export const metadata: Metadata = {
  title: "DSP Intranet",
  description: "Durgapur Steel Plant Intranet Portal",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      {/* suppressHydrationWarning on <html> and <body>: a browser extension (my Night Eye, dark-mode extensions, translators) writes its own attribute on these two tags before React loads (nighteye="disabled"), and React then reports a mismatch that is not a fault of the page. It silences only the attributes of these two tags, nothing inside the page (my request, 2026-12-31). */}
      {/* In DEVELOPMENT the browser console is written to .browser-console.log (dsp-shared/src/consoleBridge.ts); in PRODUCTION uncaught errors are sent to the error log (src/lib/errorLog/clientReport.ts). Both listen before React hydrates. */}
      <head>
        <script dangerouslySetInnerHTML={{ __html: process.env.NODE_ENV === "development" ? CONSOLE_BRIDGE_SCRIPT : CLIENT_ERROR_SCRIPT }} />
      </head>
      <body className="bg-neutral-100" suppressHydrationWarning>
        <AppToaster />
        <ImageGuard />
        <TruncationScroller />
        <AuthProvider>
          <ModalProvider>
            {/* I wrap the content in SessionGuard to ensure tab-session integrity */}
            <SessionGuard>
              <div className="bg-neutral-50 min-h-screen">
                <main>{children}</main>
              </div>
              <LoginModal />
              <AppGateModal />
            </SessionGuard>
          </ModalProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
