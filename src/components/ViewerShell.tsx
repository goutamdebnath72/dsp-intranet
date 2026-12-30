// src/components/ViewerShell.tsx
//
// This is the full-screen viewer layer, written once: the dark blurred layer over the page, with a header that holds the title (the cross to close stands in its top-right corner), and room below for whatever is being viewed. I use it as the layer of the circular viewer
// (src/components/CircularViewerLightbox.tsx, whose pages are pictures) and of the announcement PDF viewer (src/components/AnnouncementPdfViewer.tsx, whose body is the PDF), so that both look and close the same way.
// Nothing here knows what is shown: the caller puts its own canvas in `children`.
// It closes with the shared cross of dsp-shared (ModalCross, my request, 2026-12-27). The viewer fills the whole screen, so there is no room beside it: the cross stands INSIDE the top-right corner of the header, white on the dark bar, at a size of its own (--modal-x, 2.25rem, my request, 2026-12-28: 1.5rem looked too small) and level with the middle of the 3.75rem bar (0.75rem from its top).
"use client";

import React from "react";
import { motion } from "framer-motion";
import { ModalCross } from "dsp-shared/ModalCloseX";
import { usePageScrollLock } from "dsp-shared/usePageScrollLock";

export function ViewerShell({
  title,
  onClose,
  closeLabel = "Close viewer",
  zClass = "z-[150]",
  escapeOwn = false,
  children,
}: {
  title: React.ReactNode;
  onClose: () => void;
  closeLabel?: string;
  /** The layer's stacking class; the circular viewer's own is z-[150]. */
  zClass?: string;
  /** Marks the layer as taking Escape for itself, so TopBar's handler leaves that key alone (see TopBar). */
  escapeOwn?: boolean;
  children: React.ReactNode;
}) {
  usePageScrollLock(); // the layer exists only while the viewer is open: the page behind does not scroll (the one shared lock)
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className={`dsp-scrim fixed inset-0 backdrop-blur-md ${zClass} flex flex-col`}
      role="dialog"
      aria-modal="true"
      tabIndex={0}
      data-viewer-shell
      {...(escapeOwn ? { "data-escape-own": "true" } : {})}
      onClick={onClose}
      onKeyDown={(e) => e.key === "Escape" && onClose()}
    >
      {/* Top Bar Header */}
      <header className="shrink-0 bg-black/50 text-white flex items-center p-4 space-x-4 border-b border-white/10">
        <div className="flex-1 min-w-0 pr-14">
          <h1 className="text-lg font-semibold truncate">{title}</h1>
        </div>
      </header>
      {children}
      <ModalCross label={closeLabel} place="inside" onClick={onClose} className="top-3 right-4 text-white" data-viewer-close="" style={{ "--modal-x": "2.25rem" } as React.CSSProperties} />
    </motion.div>
  );
}
