"use client";

import Link from "next/link";
import { useActionState } from "react";
import {
  ArrowLeft,
  ArrowUpRight,
  CheckCircle2,
  FileHeart,
  QrCode,
} from "lucide-react";
import {
  AuthPortalShell,
  WUMI_SITE_URL,
} from "@/components/brand/auth-portal-shell";
import { PasswordInput } from "@/components/ui/password-input";
import { useHydrated } from "@/lib/use-hydrated";
import { registerPatient, type RegisterState } from "./actions";

const initial: RegisterState = { error: null };

export default function RegisterPage() {
  const [state, action, pending] = useActionState(registerPatient, initial);
  const hydrated = useHydrated();

  const leftContent = (
    <div className="space-y-4 rounded-[var(--radius-md)] border border-line-strong bg-raised/85 p-5 shadow-[var(--lift-sm)] backdrop-blur-md">
      <div className="flex items-start gap-3">
        <span className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[var(--radius-sm)] border border-line bg-sunken text-accent-ink">
          <QrCode className="h-4 w-4" aria-hidden="true" />
        </span>
        <div>
          <p className="text-sm font-medium text-ink">
            Personal QR health card
          </p>
          <p className="mt-0.5 text-xs leading-relaxed text-ink-3">
            Share your patient identifier at participating clinics, labs, and
            pharmacies and review access logs anytime.
          </p>
        </div>
      </div>

      <div className="flex items-start gap-3 border-t border-line pt-4">
        <span className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[var(--radius-sm)] border border-line bg-sunken text-tide">
          <FileHeart className="h-4 w-4" aria-hidden="true" />
        </span>
        <div>
          <p className="text-sm font-medium text-ink">
            Reports, prescriptions &amp; consent
          </p>
          <p className="mt-0.5 text-xs leading-relaxed text-ink-3">
            Track lab results, active medications, and manage which facilities
            can view your record.
          </p>
        </div>
      </div>

      <div className="flex items-center justify-between gap-3 border-t border-line pt-3.5 text-xs">
        <span className="text-ink-3">Joining as clinic or hospital staff?</span>
        <a
          href={`${WUMI_SITE_URL}/request-demo`}
          className="inline-flex items-center gap-1 font-medium text-accent-ink transition-colors hover:underline"
        >
          <span>Request facility access</span>
          <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
        </a>
      </div>
    </div>
  );

  return (
    <AuthPortalShell
      eyebrow="PATIENT PORTAL"
      heading="Create your personal Wumi account."
      subcopy="Set up your patient login to access your health record, lab reports, and consent preferences."
      leftContent={leftContent}
    >
      <div className="wumi-enter w-full max-w-md rounded-[var(--radius-lg)] border border-line bg-raised p-8 shadow-[var(--lift-md)]">
        <div className="mb-7">
          <p className="font-mono text-[11px] font-medium uppercase tracking-[0.18em] text-accent-ink">
            Wumi Health
          </p>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-ink">
            Create patient account
          </h1>
          <p className="mt-1.5 text-sm text-ink-3">
            Personal accounts for patients and family caregivers.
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
                placeholder="Ayesha Khan"
                className="w-full rounded-[var(--radius-sm)] border border-line-strong bg-sunken px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-4 outline-none transition-colors duration-150 focus:border-accent-ink"
              />
            </div>

            <div className="mb-4">
              <label
                htmlFor="register-email"
                className="mb-1.5 block text-xs font-medium text-ink-2"
              >
                Email
              </label>
              <input
                id="register-email"
                name="email"
                type="email"
                required
                autoComplete="email"
                placeholder="you@example.com"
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
                name="password"
                required
                minLength={12}
                autoComplete="new-password"
                className="w-full rounded-[var(--radius-sm)] border border-line-strong bg-sunken px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-4 outline-none transition-colors duration-150 focus:border-accent-ink"
              />
              <p className="mt-1.5 text-[11px] text-ink-3">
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

        <p className="mt-6 flex items-center justify-between gap-2 border-t border-line pt-4 text-xs text-ink-3">
          <span>Already have an account?</span>
          <Link
            href="/login"
            className="font-medium text-accent-ink transition-colors hover:underline"
          >
            Sign in
          </Link>
        </p>
      </div>
    </AuthPortalShell>
  );
}
