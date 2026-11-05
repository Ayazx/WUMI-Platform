"use client";

import { useActionState } from "react";
import { verifyTotp, type MfaState } from "./actions";

const initial: MfaState = { error: null };

export default function MfaPage() {
  const [state, action, pending] = useActionState(verifyTotp, initial);

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-950 px-6">
      <form
        action={action}
        className="w-full max-w-sm rounded-2xl border border-slate-800 bg-slate-900 p-8 shadow-xl"
      >
        <p className="text-xs font-medium uppercase tracking-[0.2em] text-teal-400">
          Wumi Health
        </p>
        <h1 className="mt-2 text-2xl font-semibold text-slate-50">
          Two-factor verification
        </h1>
        <p className="mt-1 mb-6 text-sm text-slate-400">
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
          className="mb-4 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-3 text-center text-xl tracking-[0.4em] text-slate-100 outline-none focus:border-teal-500"
        />

        {state.error && (
          <p className="mb-4 rounded-lg border border-red-900 bg-red-950/50 px-3 py-2 text-sm text-red-300">
            {state.error}
          </p>
        )}

        <button
          type="submit"
          disabled={pending}
          className="w-full rounded-lg bg-teal-600 px-3 py-2.5 text-sm font-semibold text-white transition hover:bg-teal-500 disabled:opacity-50"
        >
          {pending ? "Verifying…" : "Verify"}
        </button>
      </form>
    </main>
  );
}
