"use client";

import Link from "next/link";
import { useActionState } from "react";
import { ArrowLeft, CheckCircle2 } from "lucide-react";
import { AuthPortalShell } from "@/components/brand/auth-portal-shell";
import { PasswordInput } from "@/components/ui/password-input";
import { useHydrated } from "@/lib/use-hydrated";
import { registerPatient, type RegisterState } from "./actions";

const initial: RegisterState = { error: null };

export default function RegisterPage() {
  const [state, action, pending] = useActionState(registerPatient, initial);
  const hydrated = useHydrated();

  return (
    <AuthPortalShell
      eyebrow="PATIENT PORTAL"
      heading="Been to a Wumi clinic before?"
      subcopy="Create your account first. Next, we'll ask if a clinic already registered you and help you link that record, or set up a new profile."
    >
      <div className="wumi-enter w-full max-w-md rounded-[var(--radius-lg)] border border-line bg-raised p-5 sm:p-8 shadow-[var(--lift-md)]">
        <div className="mb-7">
          <p className="font-mono text-[11px] font-medium uppercase tracking-[0.18em] text-accent-ink">
            Wumi Health
          </p>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-ink">
            Create a patient account
          </h1>
          <p className="mt-1.5 text-sm text-ink-3">
            Use your own email address to access your records. Staff should use the invitation from their facility administrator.
          </p>
        </div>

        {state.needsVerification ? (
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
                Your account has been created. Check your email inbox to confirm
                your address, then sign in to your patient portal.
              </p>
            </div>
            <Link
              href="/login"
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-[var(--radius-sm)] bg-accent px-4 py-2.5 text-sm font-semibold text-accent-fg transition-colors duration-150 hover:bg-accent-hover"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Go to sign in</span>
            </Link>
          </div>
        ) : (
          <form action={action}>
            <div className="mb-4">
              <label
                htmlFor="register-name"
                className="mb-1.5 block text-xs font-medium text-ink-2"
              >
                Full name
              </label>
              <input
                id="register-name"
                name="fullName"
                type="text"
                required
                autoComplete="name"
                className="w-full rounded-[var(--radius-sm)] border border-line-strong bg-sunken px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-4 outline-none transition-colors duration-150 focus:border-accent-ink"
              />
            </div>

            <div className="mb-4">
              <label
                htmlFor="register-email"
                className="mb-1.5 block text-xs font-medium text-ink-2"
              >
                Email address
              </label>
              <input
                id="register-email"
                name="email"
                type="email"
                required
                autoComplete="email"
                className="w-full rounded-[var(--radius-sm)] border border-line-strong bg-sunken px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-4 outline-none transition-colors duration-150 focus:border-accent-ink"
              />
            </div>

            <div className="mb-6">
              <label
                htmlFor="register-password"
                className="mb-1.5 block text-xs font-medium text-ink-2"
              >
                Password
              </label>
              <PasswordInput
                id="register-password"
                aria-describedby="register-password-help"
                name="password"
                required
                minLength={12}
                autoComplete="new-password"
                className="w-full rounded-[var(--radius-sm)] border border-line-strong bg-sunken px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-4 outline-none transition-colors duration-150 focus:border-accent-ink"
              />
              <p id="register-password-help" className="mt-1.5 text-xs text-ink-3">
                Use at least 12 characters.
              </p>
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
              {pending ? "Creating account…" : "Create account"}
            </button>
          </form>
        )}

        {!state.needsVerification && <p className="mt-6 flex items-center justify-between gap-2 border-t border-line pt-4 text-xs text-ink-3">
          <span>Already have an account?</span>
          <Link
            href="/login"
            className="font-medium text-accent-ink transition-colors hover:underline"
          >
            Sign in
          </Link>
        </p>}

        {!state.needsVerification && <p className="mt-3 flex items-center justify-between gap-2 text-xs text-ink-3">
          <span>Are you a doctor or dentist?</span>
          <Link
            href="/join"
            className="font-medium text-accent-ink transition-colors hover:underline"
          >
            Join as a practitioner
          </Link>
        </p>}
      </div>
    </AuthPortalShell>
  );
}
