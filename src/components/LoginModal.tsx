// src/components/LoginModal.tsx
// The sign-in window closes with the shared cross of dsp-shared (ModalCross, my request, 2026-12-27).
"use client";

import React, { useState, useEffect } from "react";
import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { ModalCross, MODAL_X_FRAME_STYLE } from "dsp-shared/ModalCloseX";
import { useModal } from "@/context/ModalContext";
import { markTabSessionActive } from "./SessionGuard";
import { forgetLoginTicket, loginTicketForThisTab } from "@/lib/launch";
import { StepOne } from "./StepOne";
import { StepTwo } from "./StepTwo";
import { usePageScrollLock } from "dsp-shared/usePageScrollLock";

export default function LoginModal() {
  const { isModalOpen, closeModal } = useModal();
  usePageScrollLock(isModalOpen); // the page behind does not scroll while this window is open (the one shared lock, dsp-shared/scrollLock.ts)
  const [step, setStep] = useState(1);
  const [ticketNo, setTicketNo] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const router = useRouter();

  useEffect(() => {
    if (!isModalOpen) {
      const timer = setTimeout(() => {
        setStep(1);
        setTicketNo("");
        setPassword("");
        setError("");
        setIsLoading(false);
      }, 300);
      return () => clearTimeout(timer);
    }
  }, [isModalOpen]);

  // Opened by IMS's link, which says who is asking: the window comes up holding that ticket number, at the password, so only the password is asked ("Back" still lets another number be typed)
  useEffect(() => {
    if (!isModalOpen) return;
    const ticket = loginTicketForThisTab();
    if (ticket) { setTicketNo(ticket); setStep(2); }
  }, [isModalOpen]);

  const handleNext = () => {
    if (ticketNo.trim().length >= 1) {
      setError("");
      setStep(2);
    } else {
      setError("Please enter a valid Ticket Number.");
    }
  };

  const handleBack = () => {
    setStep(1);
    setError("");
  };

  // --- MODIFIED: handleSubmit with Tab-Session marker ---
  const handleSubmit = async () => {
    if (isLoading) return; // ignore Enter pressed twice or the button clicked while a sign-in is already running
    setIsLoading(true);
    setError("");

    const res = await signIn("credentials", {
      ticketNo: ticketNo.trim(),
      password,
      redirect: false,
    });

    if (res?.error) {
      // I clear the password: it is masked, so a person cannot see that the wrong one is still in the box and
      // would otherwise TYPE THE CORRECT ONE AFTER IT, failing again until the modal is closed and reopened.
      setPassword("");
      setError("Wrong ticket number or password.");
      setIsLoading(false);
    } else {
      // Set the tab-session marker.
      markTabSessionActive();
      forgetLoginTicket();

      closeModal();
      router.refresh(); // Reload current page context
      setIsLoading(false);
    }
  };

  const handleClose = () => {
    closeModal();
  };

  return (
    <AnimatePresence>
      {isModalOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="dsp-scrim fixed inset-0 z-50 flex items-center justify-center backdrop-blur-xs"
          onClick={handleClose}
        >
          <motion.div
            initial={{ y: -50, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 50, opacity: 0 }}
            transition={{ type: "spring", stiffness: 300, damping: 30 }}
            className="relative w-full max-w-sm lg:max-w-[min(24rem,calc(100vw-14.5rem))]"
            style={MODAL_X_FRAME_STYLE}
            onClick={(e) => e.stopPropagation()}
          >
           <div className="relative flex min-h-[23.125rem] w-full flex-col overflow-hidden rounded-lg bg-white shadow-2xl">
            <AnimatePresence mode="wait">
              {step === 1 ? (
                <StepOne
                  ticketNo={ticketNo}
                  setTicketNo={setTicketNo}
                  onNext={handleNext}
                  error={error}
                />
              ) : (
                <StepTwo
                  ticketNo={ticketNo}
                  password={password}
                  setPassword={setPassword}
                  onSubmit={handleSubmit}
                  error={error}
                  isLoading={isLoading}
                  onBack={handleBack}
                />
              )}
            </AnimatePresence>
           </div>
            <ModalCross label="Close" place="outside-inside" onClick={handleClose} />
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
