// src/components/LogoViewerModal.tsx
// It closes with the shared cross of dsp-shared, standing outside the picture (ModalCross place="outside", my request, 2026-12-27).
"use client";

import React from "react";
import Image from "next/image";
import { motion, AnimatePresence } from "framer-motion";
import { ModalCross, MODAL_X_FRAME_STYLE } from "dsp-shared/ModalCloseX";
import { usePageScrollLock } from "dsp-shared/usePageScrollLock";

interface LogoViewerModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function LogoViewerModal({ isOpen, onClose }: LogoViewerModalProps) {
  usePageScrollLock(isOpen); // the page behind does not scroll while this window is open (the one shared lock, dsp-shared/scrollLock.ts)
  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="dsp-scrim fixed inset-0 z-50 flex items-center justify-center p-4"
        >
          <motion.div
            initial={{ scale: 0.9, y: 20 }}
            animate={{ scale: 1, y: 0 }}
            exit={{ scale: 0.9, y: 20 }}
            onClick={(e) => e.stopPropagation()} // I stop the modal from closing when someone clicks inside it
            // the frame is the picture's box with its padding (26rem), not clipping; the cross follows its width
            className="relative w-[26rem] max-w-full lg:max-w-[min(26rem,calc(100vw-14.5rem))]"
            style={MODAL_X_FRAME_STYLE}
          >
            <div className="rounded-lg bg-transparent p-2">
              <div className="relative aspect-square w-full">
                <Image
                  src="/vibrant-logo.webp"
                  alt="DSP Intranet Logo - Large"
                  fill
                  className="object-contain"
                />
              </div>
            </div>
            <ModalCross label="Close" place="outside" onClick={onClose} />
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
