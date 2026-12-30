// src/components/LogoModal.tsx
// It closes with the shared cross of dsp-shared, standing outside the picture (ModalCross place="outside", my request, 2026-12-27).
"use client";

import React from "react";
import Image from "next/image";
import { motion, AnimatePresence } from "framer-motion";
import { ModalCross, MODAL_X_FRAME_STYLE } from "dsp-shared/ModalCloseX";
import { usePageScrollLock } from "dsp-shared/usePageScrollLock";

interface LogoModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function LogoModal({ isOpen, onClose }: LogoModalProps) {
  usePageScrollLock(isOpen); // the page behind does not scroll while this window is open (the one shared lock, dsp-shared/scrollLock.ts)
  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.3, ease: "easeInOut" }}
          className="dsp-scrim fixed inset-0 backdrop-blur-xs z-[60] flex items-center justify-center p-4"
          onClick={onClose} // I close the modal when the background is clicked
          role="dialog"
          aria-modal="true"
          aria-labelledby="logo-modal-title"
        >
          {/* Modal Content (Image) */}
          <motion.div
            initial={{ scale: 0.8, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.8, opacity: 0 }}
            transition={{ duration: 0.3, ease: "easeInOut" }}
            // the frame has the picture's own width (24.375rem: 390 wide), so the cross follows it; it does not clip, the picture does
            className="relative w-[24.375rem] max-w-full lg:max-w-[min(24.375rem,calc(100vw-14.5rem))]"
            style={MODAL_X_FRAME_STYLE}
            onClick={(e) => e.stopPropagation()} // I do not close the modal when the image is clicked
          >
            <h2 id="logo-modal-title" className="sr-only">SAIL Logo Enlarged</h2>
            <Image
              src="/sail-logo-bw.png"
              alt="SAIL Logo Enlarged"
              width={390} // keeps the 13:14 ratio (390x420)
              height={420}
              className="max-w-full max-h-[80vh] object-contain rounded-md" // Constrain size
              priority
            />
            <ModalCross label="Close logo view" place="outside" onClick={onClose} />
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}