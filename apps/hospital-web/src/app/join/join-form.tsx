"use client";

import Link from "next/link";
import { useActionState } from "react";
import { CheckCircle2 } from "lucide-react";
import { PasswordInput } from "@/components/ui/password-input";
import { useHydrated } from "@/lib/use-hydrated";
import type { PracticeType } from "@/lib/practitioner-onboarding";
import { joinAsPractitioner, type JoinState } from "./actions";

const initial: JoinState = { error: null };
const field =
  "w-full rounded-[var(--radius-sm)] border border-line-strong bg-sunken px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-4 outline-none transition-colors duration-150 focus:border-accent-ink";

export function JoinForm({ practiceType }: { practiceType: PracticeType }) {
  const [state, action, pending] = useActionState(joinAsPractitioner, initial);
  const hydrated = useHydrated();
  const who = practiceType === "dental" ? "dentist" : "doctor";

  if (state.needsVerification) {
    return (
      <div role="status" aria-live="polite" className="space-y-4 rounded-[var(--radius-md)] border border-success/40 bg-success-surface p-4">
        <div className="flex items-start gap-2.5 text-success">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <p className="text-sm leading-relaxed">
            Your account is created. Confirm your email, sign in, then open <strong>Your practice</strong> to send your PMDC details.
          </p>
        </div>
        <Link
          href="/practice/setup"
          className="inline-flex w-full items-center justify-center rounded-[var(--radius-sm)] bg-accent px-4 py-2.5 text-sm font-semibold text-accent-fg hover:bg-accent-hover"
        >
          Sign in and continue
        </Link>
      </div>
    );
  }

  return (
    <form action={action}>
      <input type="hidden" name="practiceType" value={practiceType} />
      <div className="mb-4">
        <label htmlFor="join-name" className="mb-1.5 block text-xs font-medium text-ink-2">Full name, as on your PMDC certificate</label>
        <input id="join-name" name="fullName" type="text" required minLength={3} autoComplete="name" className={field} />
      </div>
      <div className="mb-4">
        <label htmlFor="join-email" className="mb-1.5 block text-xs font-medium text-ink-2">Email address</label>
        <input id="join-email" name="email" type="email" required autoComplete="email" className={field} />
      </div>
      <div className="mb-4">
        <label htmlFor="join-password" className="mb-1.5 block text-xs font-medium text-ink-2">Password</label>
        <PasswordInput id="join-password" aria-describedby="join-password-help" name="password" required minLength={12} autoComplete="new-password" className={field} />
        <p id="join-password-help" className="mt-1.5 text-xs text-ink-3">Use at least 12 characters.</p>
      </div>
      <label className="mb-6 flex items-start gap-2 text-sm text-ink-2">
        <input type="checkbox" name="consent" required className="mt-1" />
        <span>I am the {who} named on the PMDC registration I will send, and I agree that Wumi checks it against the PMDC register.</span>
      </label>
      {state.error && (
        <p role="alert" className="mb-5 rounded-[var(--radius-sm)] border border-danger/40 bg-danger-surface px-3.5 py-2.5 text-sm text-danger">
          {state.error}
        </p>
      )}
      <button
        type="submit"
        disabled={pending || !hydrated}
        className="w-full rounded-[var(--radius-sm)] bg-accent px-4 py-2.5 text-sm font-semibold text-accent-fg transition-colors duration-150 hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-50"
      >
        {pending ? "Creating account…" : `Create my ${who} account`}
      </button>
    </form>
  );
}
