"use client";

import Link from "next/link";
import { useActionState } from "react";
import { ArrowLeft, CheckCircle2, Mail, ShieldCheck } from "lucide-react";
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

  const leftContent = (
    <div className="space-y-4 rounded-[var(--radius-md)] border border-line-strong bg-raised/85 p-5 shadow-[var(--lift-sm)] backdrop-blur-md">
      <div className="flex items-start gap-3">
        <span className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[var(--radius-sm)] border border-line bg-sunken text-accent-ink">
          <Mail className="h-4 w-4" aria-hidden="true" />
        </span>
        <div>
          <p className="text-sm font-medium text-ink">One-time recovery link</p>
          <p className="mt-0.5 text-xs leading-relaxed text-ink-3">
            Recovery links expire automatically. Check your inbox and spam
            folder after submitting.
          </p>
        </div>
      </div>

      <div className="flex items-start gap-3 border-t border-line pt-4">
        <span className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[var(--radius-sm)] border border-line bg-sunken text-tide">
          <ShieldCheck className="h-4 w-4" aria-hidden="true" />
        </span>
        <div>
          <p className="text-sm font-medium text-ink">
            Changed facility email?
          </p>
          <p className="mt-0.5 text-xs leading-relaxed text-ink-3">
            Contact your clinic or hospital administrator if you no longer have
            access to your staff inbox.
          </p>
        </div>
      </div>
    </div>
  );

  return (
    <AuthPortalShell
      eyebrow="ACCOUNT RECOVERY"
      heading="Reset your Wumi password."
      subcopy="Enter the email address for your staff or patient account and we will send a recovery link."
      leftContent={leftContent}
    >
      <div className="wumi-enter w-full max-w-md rounded-[var(--radius-lg)] border border-line bg-raised p-8 shadow-[var(--lift-md)]">
        <div className="mb-7">
          <p className="font-mono text-[11px] font-medium uppercase tracking-[0.18em] text-accent-ink">
            Wumi Health
          </p>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-ink">
            Forgot password
          </h1>
          <p className="mt-1.5 text-sm text-ink-3">
            We will email you a link to set a new password.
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
                Account email
              </label>
              <input
                id="forgot-email"
                name="email"
                type="email"
                required
                autoComplete="email"
                placeholder="you@wumihealth.dev"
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

        <div className="mt-6 border-t border-line pt-4">
          <Link
            href="/login"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-2 transition-colors hover:text-ink"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Back to sign in</span>
          </Link>
        </div>
      </div>
    </AuthPortalShell>
  );
}
