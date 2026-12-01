"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { ArrowLeft, Check, KeyRound, Lock } from "lucide-react";
import { AuthPortalShell } from "@/components/brand/auth-portal-shell";
import { PasswordInput } from "@/components/ui/password-input";
import { useHydrated } from "@/lib/use-hydrated";
import { updatePassword, type ResetPasswordState } from "./actions";

const initial: ResetPasswordState = { error: null };

export default function ResetPasswordPage() {
  const [state, action, pending] = useActionState(updatePassword, initial);
  const hydrated = useHydrated();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const checks = [
    { label: "At least 12 characters", met: password.length >= 12 },
    { label: "Uppercase letter", met: /[A-Z]/.test(password) },
    { label: "Lowercase letter", met: /[a-z]/.test(password) },
    { label: "Number", met: /\d/.test(password) },
    { label: "Symbol", met: /[^A-Za-z0-9]/.test(password) },
  ] as const;

  const passwordsMatch =
    confirmPassword.length > 0 && password === confirmPassword;

  const leftContent = (
    <div className="space-y-4 rounded-[var(--radius-md)] border border-line-strong bg-raised/85 p-5 shadow-[var(--lift-sm)] backdrop-blur-md">
      <div className="flex items-start gap-3">
        <span className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[var(--radius-sm)] border border-line bg-sunken text-accent-ink">
          <Lock className="h-4 w-4" aria-hidden="true" />
        </span>
        <div>
          <p className="text-sm font-medium text-ink">Password requirements</p>
          <p className="mt-0.5 text-xs leading-relaxed text-ink-3">
            Use a unique passphrase of at least 12 characters combining letters,
            numbers, and symbols.
          </p>
        </div>
      </div>

      <div className="flex items-start gap-3 border-t border-line pt-4">
        <span className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[var(--radius-sm)] border border-line bg-sunken text-tide">
          <KeyRound className="h-4 w-4" aria-hidden="true" />
        </span>
        <div>
          <p className="text-sm font-medium text-ink">Link expired?</p>
          <p className="mt-0.5 text-xs leading-relaxed text-ink-3">
            You can request a fresh recovery link at any time from the forgot
            password page.
          </p>
        </div>
      </div>
    </div>
  );

  return (
    <AuthPortalShell
      eyebrow="ACCOUNT RECOVERY"
      heading="Choose a new password."
      subcopy="Set a new password of at least 12 characters to restore access to your Wumi account."
      leftContent={leftContent}
    >
      <div className="wumi-enter w-full max-w-md rounded-[var(--radius-lg)] border border-line bg-raised p-8 shadow-[var(--lift-md)]">
        <form action={action}>
          <div className="mb-7">
            <p className="font-mono text-[11px] font-medium uppercase tracking-[0.18em] text-accent-ink">
              Wumi Health
            </p>
            <h1 className="mt-2 text-2xl font-semibold tracking-tight text-ink">
              Set new password
            </h1>
            <p className="mt-1.5 text-sm text-ink-3">
              Enter and confirm your new password below.
            </p>
          </div>

          <div className="mb-4">
            <label
              htmlFor="reset-password"
              className="mb-1.5 block text-xs font-medium text-ink-2"
            >
              New password
            </label>
            <PasswordInput
              id="reset-password"
              name="password"
              required
              minLength={12}
              autoComplete="new-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="w-full rounded-[var(--radius-sm)] border border-line-strong bg-sunken px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-4 outline-none transition-colors duration-150 focus:border-accent-ink"
            />
          </div>

          <ul
            aria-label="Password strength checklist"
            className="mb-4 grid grid-cols-2 gap-x-3 gap-y-1.5 rounded-[var(--radius-sm)] border border-line bg-sunken/70 px-3 py-2.5 text-[11px]"
          >
            {checks.map((item) => (
              <li
                key={item.label}
                className={`flex items-center gap-1.5 ${
                  item.met ? "text-success" : "text-ink-3"
                }`}
              >
                <Check
                  className={`h-3 w-3 shrink-0 ${
                    item.met ? "opacity-100" : "opacity-35"
                  }`}
                  aria-hidden="true"
                />
                <span>{item.label}</span>
              </li>
            ))}
          </ul>

          <div className="mb-6">
            <label
              htmlFor="reset-password-confirm"
              className="mb-1.5 block text-xs font-medium text-ink-2"
            >
              Confirm new password
            </label>
            <PasswordInput
              id="reset-password-confirm"
              name="confirmPassword"
              required
              minLength={12}
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              className="w-full rounded-[var(--radius-sm)] border border-line-strong bg-sunken px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-4 outline-none transition-colors duration-150 focus:border-accent-ink"
            />
            {confirmPassword.length > 0 && !passwordsMatch && (
              <p className="mt-1.5 text-xs text-danger">
                Passwords do not match yet.
              </p>
            )}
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
            {pending ? "Updating…" : "Update password"}
          </button>
        </form>

        <div className="mt-6 flex items-center justify-between gap-2 border-t border-line pt-4 text-xs">
          <Link
            href="/login"
            className="inline-flex items-center gap-1.5 font-medium text-ink-2 transition-colors hover:text-ink"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Back to sign in</span>
          </Link>
          <Link
            href="/login/forgot-password"
            className="font-medium text-accent-ink transition-colors hover:underline"
          >
            Request new link
          </Link>
        </div>
      </div>
    </AuthPortalShell>
  );
}
