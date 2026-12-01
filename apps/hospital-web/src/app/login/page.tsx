"use client";

import { useActionState } from "react";
import { DemoLoginHelper } from "@/components/demo-login-helper";
import { PasswordInput } from "@/components/ui/password-input";
import { useHydrated } from "@/lib/use-hydrated";
import { signIn, type SignInState } from "./actions";

const initial: SignInState = { error: null };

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

const MECHANISMS = [
  {
    title: "Row-level consent enforcement",
    detail:
      "Chart visibility is evaluated in the database on every read against active treatment, explicit consent, or audited break-glass.",
    dotClass: "bg-accent-ink",
  },
  {
    title: "Closed-loop lab & pharmacy rails",
    detail:
      "Diagnostic orders and prescriptions route directly to facility workbenches with LOINC results and formulary allergy checks.",
    dotClass: "bg-tide",
  },
  {
    title: "Immutable signed encounters",
    detail:
      "Finalized clinical notes lock on signature; subsequent corrections append as attributed addenda.",
    dotClass: "bg-success",
  },
] as const;

export default function LoginPage() {
  const [state, action, pending] = useActionState(signIn, initial);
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
              Workstation
            </span>
          </div>
        </div>

        <div className="my-auto max-w-lg py-12">
          <p className="font-mono text-[11px] font-medium uppercase tracking-[0.18em] text-accent-ink">
            Clinical Infrastructure
          </p>
          <h2 className="mt-3 text-balance text-3xl font-semibold leading-[1.15] tracking-tight text-ink xl:text-[2.125rem]">
            Consent-governed clinical records, lab &amp; pharmacy rails — one
            unified workstation.
          </h2>
          <p className="mt-4 text-sm leading-relaxed text-ink-2">
            Every clinic encounter, diagnostic result, and dispense writes to
            one longitudinal record the patient owns.
          </p>

          <ul className="mt-8 space-y-4 border-t border-line pt-8">
            {MECHANISMS.map((item) => (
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
          Wumi Health · Staff Access · AAL2 Protected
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
              Workstation sign in
            </h1>
            <p className="mt-1.5 text-sm text-ink-3">
              Clinic, lab and pharmacy staff.
            </p>
          </div>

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
            <label
              htmlFor="login-password"
              className="mb-1.5 block text-xs font-medium text-ink-2"
            >
              Password
            </label>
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
            className="w-full rounded-[var(--radius-sm)] bg-accent px-4 py-2.5 text-sm font-semibold text-on-brand transition-colors duration-150 hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-50"
          >
            {pending ? "Signing in…" : "Sign in"}
          </button>

          <DemoLoginHelper />

          <p className="mt-6 border-t border-line pt-4 text-xs text-ink-4">
            Two-factor verification is required for all clinical and operational
            roles. Every chart read is recorded in the audit log.
          </p>
        </form>
      </section>
    </main>
  );
}
