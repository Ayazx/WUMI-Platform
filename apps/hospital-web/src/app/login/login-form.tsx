"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useActionState } from "react";
import { ArrowUpRight, CheckCircle2 } from "lucide-react";
import {
  AuthPortalShell,
  WUMI_SITE_URL,
} from "@/components/brand/auth-portal-shell";
import type { ReactNode } from "react";
import { PasswordInput } from "@/components/ui/password-input";
import { useHydrated } from "@/lib/use-hydrated";
import { signIn, type SignInState } from "./actions";

const initial: SignInState = { error: null };

function LoginStatusBanner() {
  const searchParams = useSearchParams();
  const ok = searchParams.get("ok");

  if (ok === "local_signout") {
    return <p role="status" className="mb-5 text-sm text-ink-2">You have signed out of this browser. The authentication service could not confirm sign-out on other devices.</p>;
  }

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

export function LoginForm({ demo }: { demo: ReactNode }) {
  const [state, action, pending] = useActionState(signIn, initial);
  const hydrated = useHydrated();

  const leftContent = (
    <p className="flex flex-wrap items-center gap-2 text-sm text-ink-2">
      Setting up a new clinic?
      <a href={`${WUMI_SITE_URL}/request-demo`} className="inline-flex items-center gap-1 font-medium text-accent-ink hover:underline">
        Request onboarding <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
      </a>
    </p>
  );

  return (
    <AuthPortalShell
      eyebrow="Account access"
      heading="Your Wumi Health account"
      subcopy="Patients use their personal email. Staff use the email linked to their facility."
      leftContent={leftContent}
    >
      <div className="wumi-enter w-full max-w-md rounded-[var(--radius-lg)] border border-line bg-raised p-5 sm:p-8 shadow-[var(--lift-md)]">
        <form action={action}>
          <div className="mb-7">
            <h1 className="mt-2 text-2xl font-semibold tracking-tight text-ink">
              Sign in to Wumi Health
            </h1>
            <p className="mt-1.5 text-sm text-ink-3">
              Enter the email address associated with your account.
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
              Email address
            </label>
            <input
              id="login-email"
              name="email"
              type="email"
              required
              autoComplete="username"
              className="w-full rounded-[var(--radius-sm)] border border-line-strong bg-sunken px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-4 outline-none transition-colors duration-150 focus:border-accent-ink"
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

          {demo}
        </form>

        <p className="mt-6 flex items-center justify-between gap-2 border-t border-line pt-4 text-xs text-ink-3">
          <span>New patient?</span>
          <Link
            href="/register"
            className="font-medium text-accent-ink transition-colors hover:underline"
          >
            Create a patient account
          </Link>
        </p>
      </div>
    </AuthPortalShell>
  );
}
