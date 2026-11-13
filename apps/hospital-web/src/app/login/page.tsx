"use client";

import { useActionState } from "react";
import { useHydrated } from "@/lib/use-hydrated";
import { signIn, type SignInState } from "./actions";

const initial: SignInState = { error: null };

export default function LoginPage() {
  const [state, action, pending] = useActionState(signIn, initial);
  const hydrated = useHydrated();

  return (
    <main className="flex min-h-screen items-center justify-center bg-surface px-6">
      <form
        action={action}
        className="w-full max-w-sm rounded-2xl border border-line bg-raised p-8 shadow-xl"
      >
        <div className="mb-8">
          <p className="text-xs font-medium uppercase tracking-[0.2em] text-accent-ink">
            Wumi Health
          </p>
          <h1 className="mt-2 text-2xl font-semibold text-ink">
            Workstation sign in
          </h1>
          <p className="mt-1 text-sm text-ink-3">
            Clinic, lab and pharmacy staff.
          </p>
        </div>

        <label className="mb-4 block">
          <span className="mb-1.5 block text-xs font-medium text-ink-3">
            Staff email
          </span>
          <input
            name="email"
            type="email"
            required
            autoComplete="username"
            className="w-full rounded-lg border border-line-strong bg-surface px-3 py-2 text-sm text-ink outline-none focus:border-accent"
            placeholder="doctor@wumihealth.dev"
          />
        </label>

        <label className="mb-5 block">
          <span className="mb-1.5 block text-xs font-medium text-ink-3">
            Password
          </span>
          <input
            name="password"
            type="password"
            required
            autoComplete="current-password"
            className="w-full rounded-lg border border-line-strong bg-surface px-3 py-2 text-sm text-ink outline-none focus:border-accent"
          />
        </label>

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
          {pending ? "Signing in…" : "Sign in"}
        </button>
      </form>
    </main>
  );
}
