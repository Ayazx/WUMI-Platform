"use client";

import Link from "next/link";
import { useActionState } from "react";
import { ArrowLeft, CheckCircle2 } from "lucide-react";
import { AuthPortalShell } from "@/components/brand/auth-portal-shell";
import { useHydrated } from "@/lib/use-hydrated";
import {
  requestPasswordReset,
  type ForgotPasswordState,
} from "./actions";

const initial: ForgotPasswordState = { submitted: false, error: null };

export default function ForgotPasswordPage() {
  const [state, action, pending] = useActionState(
    requestPasswordReset,
    initial,
  );
  const hydrated = useHydrated();

  return (
    <AuthPortalShell
      eyebrow="ACCOUNT RECOVERY"
      heading="Lost access to your email?"
      subcopy="Staff: contact your facility administrator. Patients: ask the front desk of the clinic where you registered to update your email."
    >
      <div className="wumi-enter w-full max-w-md rounded-[var(--radius-lg)] border border-line bg-raised p-5 sm:p-8 shadow-[var(--lift-md)]">
        <div className="mb-7">
          <p className="font-mono text-[11px] font-medium uppercase tracking-[0.18em] text-accent-ink">
            Wumi Health
          </p>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-ink">
            Forgot password
          </h1>
          <p className="mt-1.5 text-sm text-ink-3">
            Enter the email address you use to sign in.
          </p>
        </div>

        {state.submitted ? (
          <div
            role="status"
            aria-live="polite"
            className="space-y-4 rounded-[var(--radius-md)] border border-success/40 bg-success-surface p-4"
          >
            <div className="flex items-start gap-2.5 text-success">
              <CheckCircle2
                className="mt-0.5 h-4 w-4 shrink-0"
                aria-hidden="true"
              />
              <p className="text-sm leading-relaxed">
                If an account matches that email, a password reset link has been
                sent. Check your inbox and spam folder.
              </p>
            </div>
            <Link
              href="/login"
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-[var(--radius-sm)] bg-accent px-4 py-2.5 text-sm font-semibold text-accent-fg transition-colors duration-150 hover:bg-accent-hover"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Back to sign in</span>
            </Link>
          </div>
        ) : (
          <form action={action}>
            <div className="mb-6">
              <label
                htmlFor="forgot-email"
                className="mb-1.5 block text-xs font-medium text-ink-2"
              >
                Email address
              </label>
              <input
                id="forgot-email"
                name="email"
                type="email"
                required
                autoComplete="email"
                className="w-full rounded-[var(--radius-sm)] border border-line-strong bg-sunken px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-4 outline-none transition-colors duration-150 focus:border-accent-ink"
              />
            </div>

            {state.error && (
              <p
                role="alert"
                className="mb-5 rounded-[var(--radius-sm)] border border-danger/40 bg-danger-surface px-3.5 py-2.5 text-sm text-danger"
              >
                {state.error}
              </p>
            )}

            <button
              type="submit"
              disabled={pending || !hydrated}
              className="w-full rounded-[var(--radius-sm)] bg-accent px-4 py-2.5 text-sm font-semibold text-accent-fg transition-colors duration-150 hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-50"
            >
              {pending ? "Sending…" : "Send reset link"}
            </button>
          </form>
        )}

        {!state.submitted && <div className="mt-6 border-t border-line pt-4">
          <Link
            href="/login"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-2 transition-colors hover:text-ink"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Back to sign in</span>
          </Link>
        </div>}
      </div>
    </AuthPortalShell>
  );
}
