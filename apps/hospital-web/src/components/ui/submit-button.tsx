"use client";

import type { ButtonHTMLAttributes } from "react";
import { useFormStatus } from "react-dom";
import { useHydrated } from "@/lib/use-hydrated";

/**
 * A submit button that stays disabled until React can handle the submit.
 *
 * Before hydration, a submit on a server-action form is silently dropped: no
 * request, no error, no banner. The user believes the clinical action was taken
 * (G-81 — reproduced on Prescribe, Dispense and Sign-and-release). Staying
 * disabled is the only honest state: a dead control is better than a lying one.
 *
 * Consequence, stated plainly: this workstation requires JavaScript. Its no-JS
 * fallback is gone, and that is a deliberate trade — a silent no-op on a
 * medication dispense is not an acceptable failure mode.
 */
export function SubmitButton({
  className = "",
  disabled,
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement>) {
  const hydrated = useHydrated();
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={Boolean(disabled) || !hydrated || pending}
      aria-busy={pending || undefined}
      className={`${className} transition-colors duration-150 ease-[var(--ease-out-expo)] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 disabled:active:scale-100`}
      {...props}
    >
      {children}
    </button>
  );
}
