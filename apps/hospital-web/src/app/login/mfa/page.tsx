"use client";

import { useActionState } from "react";
import { useHydrated } from "@/lib/use-hydrated";
import { verifyTotp, type MfaState } from "./actions";

const initial: MfaState = { error: null };

export default function MfaPage() {
  const [state, action, pending] = useActionState(verifyTotp, initial);
  const hydrated = useHydrated();

  return (
    <main className="flex min-h-screen items-center justify-center bg-surface px-6">
      <form
        action={action}
        className="w-full max-w-sm rounded-2xl border border-line bg-raised p-8 shadow-xl"
      >
        <p className="text-xs font-medium uppercase tracking-[0.2em] text-accent-ink">
          Wumi Health
        </p>
        <h1 className="mt-2 text-2xl font-semibold text-ink">
          Two-factor verification
        </h1>
        <p className="mt-1 mb-6 text-sm text-ink-3">
          Staff accounts require a code from your authenticator app.
        </p>

        <input
          name="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          required
          autoFocus
          placeholder="000000"
          className="mb-4 w-full rounded-lg border border-line-strong bg-surface px-3 py-3 text-center text-xl tracking-[0.4em] text-ink outline-none focus:border-accent"
        />

        {state.error && (
          <p className="mb-4 rounded-lg border border-danger/40 bg-danger-surface/50 px-3 py-2 text-sm text-danger">
            {state.error}
          </p>
        )}

        <button
          type="submit"
          disabled={pending || !hydrated}
          className="w-full rounded-lg bg-accent px-3 py-2.5 text-sm font-semibold text-white transition hover:bg-accent-hover disabled:opacity-50"
        >
          {pending ? "Verifying…" : "Verify"}
        </button>
      </form>
    </main>
  );
}
