"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useActionState } from "react";
import { ArrowUpRight, CheckCircle2, ShieldCheck, UserRound } from "lucide-react";
import {
  AuthPortalShell,
  WUMI_SITE_URL,
} from "@/components/brand/auth-portal-shell";
import { DemoLoginHelper } from "@/components/demo-login-helper";
import { PasswordInput } from "@/components/ui/password-input";
import { useHydrated } from "@/lib/use-hydrated";
import { signIn, type SignInState } from "./actions";

const initial: SignInState = { error: null };

function LoginStatusBanner() {
  const searchParams = useSearchParams();
  const ok = searchParams.get("ok");

  if (ok === "password_reset") {
    return (
      <p
        role="status"
        aria-live="polite"
        className="mb-5 flex items-start gap-2 rounded-[var(--radius-sm)] border border-success/40 bg-success-surface px-3.5 py-2.5 text-xs leading-relaxed text-success"
      >
        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>
          Your password has been updated. Sign in with your new password.
        </span>
      </p>
    );
  }

  if (ok === "registered") {
    return (
      <p
        role="status"
        aria-live="polite"
        className="mb-5 flex items-start gap-2 rounded-[var(--radius-sm)] border border-success/40 bg-success-surface px-3.5 py-2.5 text-xs leading-relaxed text-success"
      >
        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>
          Account created. Verify your email if prompted, then sign in below.
        </span>
      </p>
    );
  }

  return null;
}

export default function LoginPage() {
  const [state, action, pending] = useActionState(signIn, initial);
  const hydrated = useHydrated();

  const leftContent = (
    <div className="space-y-4 rounded-[var(--radius-md)] border border-line-strong bg-raised/85 p-5 shadow-[var(--lift-sm)] backdrop-blur-md">
      <div className="flex items-start gap-3">
        <span className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[var(--radius-sm)] border border-line bg-sunken text-accent-ink">
          <ShieldCheck className="h-4 w-4" aria-hidden="true" />
        </span>
        <div>
          <p className="text-sm font-medium text-ink">Staff &amp; clinicians</p>
          <p className="mt-0.5 text-xs leading-relaxed text-ink-3">
            Sign in with your facility email, then confirm with your 6-digit
            authenticator code on Step 2.
          </p>
        </div>
      </div>

      <div className="flex items-start gap-3 border-t border-line pt-4">
        <span className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[var(--radius-sm)] border border-line bg-sunken text-tide">
          <UserRound className="h-4 w-4" aria-hidden="true" />
        </span>
        <div>
          <p className="text-sm font-medium text-ink">Patients</p>
          <p className="mt-0.5 text-xs leading-relaxed text-ink-3">
            Access your personal record, QR health card, released lab reports,
            and consent controls.
          </p>
        </div>
      </div>

      <div className="flex items-center justify-between gap-3 border-t border-line pt-3.5 text-xs">
        <span className="text-ink-3">New clinic or branch?</span>
        <a
          href={`${WUMI_SITE_URL}/request-demo`}
          className="inline-flex items-center gap-1 font-medium text-accent-ink transition-colors hover:underline"
        >
          <span>Request onboarding</span>
          <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
        </a>
      </div>
    </div>
  );

  return (
    <AuthPortalShell
      eyebrow="WUMI ACCESS PORTAL"
      heading="Sign in to your clinic or patient record."
      subcopy="Use your facility staff credentials or personal Wumi patient account to continue."
      leftContent={leftContent}
    >
      <div className="wumi-enter w-full max-w-md rounded-[var(--radius-lg)] border border-line bg-raised p-8 shadow-[var(--lift-md)]">
        <form action={action}>
          <div className="mb-7">
            <p className="font-mono text-[11px] font-medium uppercase tracking-[0.18em] text-accent-ink">
              Wumi Health
            </p>
            <h1 className="mt-2 text-2xl font-semibold tracking-tight text-ink">
              Workstation sign in
            </h1>
            <p className="mt-1.5 text-sm text-ink-3">
              Clinic, lab, pharmacy staff and patients.
            </p>
          </div>

          <Suspense fallback={null}>
            <LoginStatusBanner />
          </Suspense>

          <div className="mb-4">
            <label
              htmlFor="login-email"
              className="mb-1.5 block text-xs font-medium text-ink-2"
            >
              Staff email
            </label>
            <input
              id="login-email"
              name="email"
              type="email"
              required
              autoComplete="username"
              className="w-full rounded-[var(--radius-sm)] border border-line-strong bg-sunken px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-4 outline-none transition-colors duration-150 focus:border-accent-ink"
              placeholder="doctor@wumihealth.dev"
            />
          </div>

          <div className="mb-6">
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <label
                htmlFor="login-password"
                className="block text-xs font-medium text-ink-2"
              >
                Password
              </label>
              <Link
                href="/login/forgot-password"
                className="text-xs font-medium text-accent-ink transition-colors hover:underline"
              >
                Forgot password?
              </Link>
            </div>
            <PasswordInput
              id="login-password"
              name="password"
              required
              autoComplete="current-password"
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
            {pending ? "Signing in…" : "Sign in"}
          </button>

          <DemoLoginHelper />
        </form>

        <p className="mt-6 flex items-center justify-between gap-2 border-t border-line pt-4 text-xs text-ink-3">
          <span>Personal patient account?</span>
          <Link
            href="/register"
            className="font-medium text-accent-ink transition-colors hover:underline"
          >
            Create account
          </Link>
        </p>
      </div>
    </AuthPortalShell>
  );
}
