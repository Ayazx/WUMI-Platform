"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { AuthPortalShell } from "@/components/brand/auth-portal-shell";
import { PasswordInput } from "@/components/ui/password-input";
import { useHydrated } from "@/lib/use-hydrated";
import { updatePassword, type ResetPasswordState } from "./actions";

const initial: ResetPasswordState = { error: null };

export function ResetPasswordForm({ recoveryCode, flowId }: { recoveryCode: string; flowId: string }) {
  const [state, action, pending] = useActionState(updatePassword, initial);
  const hydrated = useHydrated();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const passwordsMatch =
    confirmPassword.length > 0 && password === confirmPassword;

  return (
    <AuthPortalShell
      eyebrow="ACCOUNT RECOVERY"
      heading="Keep your account secure"
      subcopy="Choose a password you only use for Wumi Health. You can save it in your password manager."
    >
      <div className="wumi-enter w-full max-w-md rounded-[var(--radius-lg)] border border-line bg-raised p-5 sm:p-8 shadow-[var(--lift-md)]">
        {state.recoveryLinkInvalid ? (
          <section aria-labelledby="recovery-heading">
            <h1 id="recovery-heading" className="text-2xl font-semibold text-ink">Request a new reset link</h1>
            <p role="alert" className="mt-2 text-sm text-ink-2">{state.error}</p>
            <Link href="/login/forgot-password" className="mt-5 inline-flex rounded-[var(--radius-sm)] bg-accent px-4 py-2.5 text-sm font-semibold text-accent-fg">Request a new link</Link>
          </section>
        ) : <form action={action}>
          <input type="hidden" name="flowId" value={flowId} />
          <input type="hidden" name="recoveryCode" value={recoveryCode} />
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
              aria-describedby="reset-password-help"
              name="password"
              required
              minLength={12}
              autoComplete="new-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="w-full rounded-[var(--radius-sm)] border border-line-strong bg-sunken px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-4 outline-none transition-colors duration-150 focus:border-accent-ink"
            />
          </div>

          <p id="reset-password-help" className="mb-4 text-xs text-ink-2">Use at least 12 characters.</p>

          <div className="mb-6">
            <label
              htmlFor="reset-password-confirm"
              className="mb-1.5 block text-xs font-medium text-ink-2"
            >
              Confirm new password
            </label>
            <PasswordInput
              id="reset-password-confirm"
              aria-invalid={confirmPassword.length > 0 && !passwordsMatch}
              aria-describedby={!passwordsMatch && confirmPassword ? "reset-mismatch" : undefined}
              name="confirmPassword"
              required
              minLength={12}
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              className="w-full rounded-[var(--radius-sm)] border border-line-strong bg-sunken px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-4 outline-none transition-colors duration-150 focus:border-accent-ink"
            />
            {confirmPassword.length > 0 && !passwordsMatch && (
              <p id="reset-mismatch" className="mt-1.5 text-xs text-danger">
                Passwords do not match yet.
              </p>
            )}
          </div>

          {/* The live mismatch hint already says it; one message, not two (Matrix D148). */}
          {state.error && !(confirmPassword.length > 0 && !passwordsMatch) && (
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
        </form>}

        <div className="mt-6 flex items-center justify-between gap-2 border-t border-line pt-4 text-xs">
          <Link
            href="/login"
            className="inline-flex items-center gap-1.5 font-medium text-ink-2 transition-colors hover:text-ink"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Back to sign in</span>
          </Link>
          {!state.recoveryLinkInvalid && <Link
            href="/login/forgot-password"
            className="font-medium text-accent-ink transition-colors hover:underline"
          >
            Request new link
          </Link>}
        </div>
      </div>
    </AuthPortalShell>
  );
}
