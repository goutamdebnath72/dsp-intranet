// src/components/StepTwo.tsx
'use client';

import { useEffect } from 'react';
import { motion } from 'framer-motion';
import { ArrowLeft } from "lucide-react";
import { AnimatedInput } from './AnimatedInput';

import { PASSWORD_MODULE_ENABLED } from "@/lib/security/passwordModule";
import { Spinner } from "dsp-shared/Spinner";

export const StepTwo = ({ ticketNo, password, setPassword, onSubmit, error, isLoading, onBack }: any) => {
  // After a failed attempt the password is cleared (see LoginModal); I put the cursor back in the empty field
  // so the next thing typed is the whole password, not an addition to the old one.
  useEffect(() => {
    if (error) document.getElementById('password')?.focus();
  }, [error]);

  return (
    <motion.div
      key="step2"
      initial={{ x: '50%', opacity: 0 }}
      animate={{ x: '0%', opacity: 1 }}
      className="flex flex-col grow p-8"
    >
      <div>
        <h2 className="mb-2 text-2xl font-bold font-heading text-neutral-800">Enter Password</h2>
        <p className="h-5 text-red-600 text-sm">{error || ' '}</p>
      </div>
      <div className="my-auto space-y-8">
        <AnimatedInput
          id="ticketNoDisplay"
          label="Ticket Number"
          value={ticketNo}
          disabled={true}
        />
        <AnimatedInput
          id="password"
          label="Password"
          type="password"
          value={password}
          onChange={(e: any) => setPassword(e.target.value)}
          onKeyDown={(e: any) => { if (e.key === 'Enter') { e.preventDefault(); onSubmit(e); } }}
          autoFocus
          selectOnFocus
        />
        {PASSWORD_MODULE_ENABLED && <p className="-mt-5 text-xs text-neutral-500">First time? Your password is your SAIL Personal No. You can change it after signing in (your name at the top right, then Change password).</p>}
      </div>

      <div className="mt-auto flex flex-col items-center">
        <button
          onClick={onBack}
          className="flex items-center text-sm text-neutral-500 hover:text-primary-600 transition-colors mb-4 -translate-x-1"        >
          <ArrowLeft size={16} className="mr-1" />
          Back
        </button>
        <button
          onClick={onSubmit}
          disabled={isLoading}
          className="flex flex-col items-center text-neutral-600 hover:text-primary-600 transition-colors disabled:opacity-50"
        >
          <span className="font-semibold text-lg">
            {isLoading ? <Spinner /> : 'Sign In'}
          </span>
        </button>
      </div>
    </motion.div>
  );
};