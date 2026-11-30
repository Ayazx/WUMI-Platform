"use client";

import { useActionState } from "react";
import { useHydrated } from "@/lib/use-hydrated";
import { verifyTotp, type MfaState } from "./actions";

const initial: MfaState = { error: null };

function WumiMark() {
  return (
    <svg
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className="shrink-0 text-accent-ink"
    >
      <rect
        x="2.25"
        y="2.25"
        width="19.5"
        height="19.5"
        rx="5"
        stroke="currentColor"
        strokeWidth="1.5"
      />
      <path
        d="M6.5 9.25L9.2 15.25L12 10.25L14.8 15.25L17.5 9.25"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

const SECURITY_NOTES = [
  {
    title: "AAL2 session elevation",
    detail:
      "Patient records, lab sign-offs, and dispensary actions require a verified second factor before opening.",
    dotClass: "bg-accent-ink",
  },
  {
    title: "Time-based one-time code",
    detail:
      "Enter the 6-digit code from your enrolled TOTP authenticator app.",
    dotClass: "bg-tide",
  },
  {
    title: "Audited staff sessions",
    detail:
      "Active sessions can be reviewed and revoked at any time from your workstation header.",
    dotClass: "bg-success",
  },
] as const;

export default function MfaPage() {
  const [state, action, pending] = useActionState(verifyTotp, initial);
  const hydrated = useHydrated();

  return (
    <main className="grid min-h-screen bg-surface lg:grid-cols-[1.1fr_1fr]">
      <section className="hidden flex-col justify-between border-e border-line bg-band px-12 py-12 lg:flex xl:px-16">
        <div className="flex items-center gap-3">
          <WumiMark />
          <div className="flex items-baseline gap-2.5">
            <span className="font-mono text-xs font-semibold uppercase tracking-[0.2em] text-ink">
              Wumi Health
            </span>
            <span aria-hidden="true" className="text-ink-4">
              /
            </span>
            <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-ink-3">
              Verification
            </span>
          </div>
        </div>

        <div className="my-auto max-w-lg py-12">
          <p className="font-mono text-[11px] font-medium uppercase tracking-[0.18em] text-accent-ink">
            Session Security
          </p>
          <h2 className="mt-3 text-balance text-3xl font-semibold leading-[1.15] tracking-tight text-ink xl:text-[2.125rem]">
            Two-factor verification protects every patient chart.
          </h2>
          <p className="mt-4 text-sm leading-relaxed text-ink-2">
            Confirm your identity with your authenticator app to elevate this
            workstation session.
          </p>

          <ul className="mt-8 space-y-4 border-t border-line pt-8">
            {SECURITY_NOTES.map((item) => (
              <li key={item.title} className="flex items-start gap-3">
                <span
                  aria-hidden="true"
                  className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${item.dotClass}`}
                />
                <div>
                  <p className="text-sm font-medium text-ink">{item.title}</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-ink-3">
                    {item.detail}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-ink-4">
          Wumi Health · Staff Access · AAL2 Enforcement
        </p>
      </section>

      <section className="flex flex-col items-center justify-center bg-surface px-6 py-12 sm:px-10">
        <div className="mb-8 flex items-center gap-2.5 lg:hidden">
          <WumiMark />
          <span className="font-mono text-xs font-semibold uppercase tracking-[0.2em] text-ink">
            Wumi Health
          </span>
        </div>

        <form
          action={action}
          className="w-full max-w-md rounded-[var(--radius-lg)] border border-line bg-raised p-8 shadow-[var(--lift-md)]"
        >
          <div className="mb-7">
            <p className="font-mono text-[11px] font-medium uppercase tracking-[0.18em] text-accent-ink">
              Wumi Health
            </p>
            <h1 className="mt-2 text-2xl font-semibold tracking-tight text-ink">
              Two-factor verification
            </h1>
            <p className="mt-1.5 text-sm text-ink-3">
              Staff accounts require a code from your authenticator app.
            </p>
          </div>

          <label className="mb-5 block">
            <span className="mb-1.5 block text-xs font-medium text-ink-2">
              6-digit authenticator code
            </span>
            <input
              name="code"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              required
              autoFocus
              placeholder="000000"
              className="w-full rounded-[var(--radius-sm)] border border-line-strong bg-sunken px-4 py-3.5 text-center font-mono text-2xl font-medium tracking-[0.45em] tabular-nums text-ink placeholder:text-ink-4 outline-none transition-colors duration-150 focus:border-accent-ink"
            />
          </label>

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
            className="w-full rounded-[var(--radius-sm)] bg-accent px-4 py-2.5 text-sm font-semibold text-white transition-colors duration-150 hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-50"
          >
            {pending ? "Verifying…" : "Verify"}
          </button>

          <p className="mt-6 border-t border-line pt-4 text-xs text-ink-4">
            Lost access to your authenticator device? Contact your facility
            administrator to reset your enrollment.
          </p>
        </form>
      </section>
    </main>
  );
}
