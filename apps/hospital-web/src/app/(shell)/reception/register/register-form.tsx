"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Info,
  KeyRound,
  SearchCheck,
  UserPlus,
} from "lucide-react";
import { SectionCard } from "@/components/ui/section-card";
import { SubmitButton } from "@/components/ui/submit-button";
import {
  submitPatientRegistration,
  type RegisterActionState,
} from "./actions";

const initialState: RegisterActionState = {};

const INPUT_CLASS =
  "w-full rounded-[var(--radius-sm)] border border-line-strong bg-surface px-3 py-2 text-sm text-ink placeholder:text-ink-4 transition-colors focus:border-accent-ink";

const LABEL_CLASS =
  "grid gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-3";

export function RegisterForm() {
  const [state, formAction] = useActionState(submitPatientRegistration, initialState);
  const [requestId, setRequestId] = useState(() => crypto.randomUUID());

  const resetForNext = () => {
    setRequestId(crypto.randomUUID());
  };

  return (
    <div className="max-w-2xl space-y-5">
      {state.status === "registered" && state.patientId && (
        <div
          className="rounded-[var(--radius-md)] border border-success/35 bg-success-surface px-5 py-4 text-sm text-success shadow-[var(--lift-sm)]"
          role="status"
        >
          <div className="flex items-start gap-2.5">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <p className="font-semibold">Patient registered.</p>
              {state.appId && (
                <p className="mt-2 font-mono text-xs text-ink-2">
                  App ID: <strong className="text-ink">{state.appId}</strong>
                </p>
              )}
              {state.claimCode && (
                <p className="mt-1.5 rounded-[var(--radius-sm)] border border-success/30 bg-surface/70 px-3 py-2 font-mono text-xs text-ink-2">
                  One-time claim code ({state.claimPath ?? "printed_code"}):{" "}
                  <strong className="text-ink">{state.claimCode}</strong> — hand this to the
                  patient now; it will not be shown again.
                </p>
              )}
              <div className="mt-3 flex flex-wrap items-center gap-4 text-xs font-medium">
                <Link
                  href={`/patients/${state.patientId}`}
                  className="text-accent-ink underline underline-offset-2 hover:text-ink"
                >
                  Open patient record →
                </Link>
                <button
                  type="button"
                  onClick={resetForNext}
                  className="inline-flex items-center gap-1 text-ink-3 underline underline-offset-2 hover:text-ink"
                >
                  <KeyRound className="h-3 w-3" aria-hidden="true" />
                  <span>New registration key</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {state.status === "already_active" && state.patientId && (
        <div
          className="rounded-[var(--radius-md)] border border-accent-ink/35 bg-accent-surface px-5 py-4 text-sm text-accent-ink shadow-[var(--lift-sm)]"
          role="status"
        >
          <div className="flex items-start gap-2.5">
            <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <p className="font-semibold">Patient already active.</p>
              <p className="mt-1 text-xs text-ink-2">
                An active record with this CNIC already exists.
              </p>
              <Link
                href={`/patients/${state.patientId}`}
                className="mt-2.5 inline-block text-xs font-medium underline underline-offset-2 hover:text-ink"
              >
                Open existing patient record →
              </Link>
            </div>
          </div>
        </div>
      )}

      {state.error && (
        <div
          className="flex items-start gap-2.5 rounded-[var(--radius-md)] border border-warn/35 bg-warn-surface px-4 py-3 text-sm font-medium text-warn shadow-[var(--lift-sm)]"
          role="alert"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{state.error}</span>
        </div>
      )}

      {state.dupes && state.dupes.possible && (
        <div className="rounded-[var(--radius-md)] border border-warn/35 bg-warn-surface px-5 py-4 text-sm text-warn shadow-[var(--lift-sm)]">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <span className="font-mono text-xs font-semibold uppercase tracking-[0.08em]">
                Possible duplicate ({state.dupes.count}):
              </span>
              {state.dupes.reasons.map((r) => (
                <p key={r} className="mt-1 text-sm">
                  {r}
                </p>
              ))}
              <p className="mt-2 text-xs text-ink-2">
                Review the match above. Click &ldquo;Register anyway&rdquo; to create a new record.
              </p>
            </div>
          </div>
        </div>
      )}

      {state.dupes && !state.dupes.possible && (
        <div
          className="flex items-center gap-2 rounded-[var(--radius-md)] border border-success/35 bg-success-surface px-4 py-2.5 text-xs font-medium text-success"
          role="status"
        >
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>No possible duplicates found.</span>
        </div>
      )}

      <SectionCard
        title="Patient intake"
        description="Verify CNIC and demographics before creating a record. Run a duplicate check first if unsure."
      >
        <form action={formAction} className="space-y-6">
          <input type="hidden" name="requestId" value={requestId} />
          <input
            type="hidden"
            name="confirmDuplicate"
            value={state.dupes?.possible ? "true" : "false"}
          />

          <div className="space-y-4">
            <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-4">
              Identity
            </p>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label className={LABEL_CLASS}>
                <span>Given name</span>
                <input name="givenName" className={INPUT_CLASS} />
              </label>
              <label className={LABEL_CLASS}>
                <span>Family name</span>
                <input name="familyName" className={INPUT_CLASS} />
              </label>
            </div>

            <label className={LABEL_CLASS}>
              <span>CNIC</span>
              <input
                name="cnic"
                placeholder="33200-1234567-8"
                inputMode="numeric"
                pattern="^\d{13}$|^\d{5}-\d{7}-\d$"
                className={`${INPUT_CLASS} font-mono`}
              />
            </label>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label className={LABEL_CLASS}>
                <span>Date of birth</span>
                <input name="birthDate" type="date" className={INPUT_CLASS} />
              </label>
              <label className={LABEL_CLASS}>
                <span>Gender</span>
                <select name="gender" className={INPUT_CLASS}>
                  <option value="">Select…</option>
                  <option value="male">Male</option>
                  <option value="female">Female</option>
                  <option value="other">Other</option>
                </select>
              </label>
            </div>
          </div>

          <div className="space-y-4 border-t border-line pt-5">
            <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-4">
              Contact
            </p>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label className={LABEL_CLASS}>
                <span>Phone</span>
                <input
                  name="phone"
                  inputMode="tel"
                  placeholder="03001234567 or +923001234567"
                  className={INPUT_CLASS}
                />
              </label>
              <label className={LABEL_CLASS}>
                <span>Email (optional)</span>
                <input name="email" type="email" className={INPUT_CLASS} />
              </label>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 border-t border-line pt-5">
            <SubmitButton
              name="intent"
              value="register"
              className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] bg-accent px-4 py-2 text-sm font-semibold text-accent-fg hover:bg-accent-hover"
            >
              <UserPlus className="h-4 w-4" aria-hidden="true" />
              <span>{state.dupes?.possible ? "Register anyway" : "Register patient"}</span>
            </SubmitButton>
            <button
              type="submit"
              name="intent"
              value="check_duplicates"
              className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-line-strong bg-surface px-4 py-2 text-sm font-medium text-ink-2 transition-colors hover:bg-hover hover:text-ink"
            >
              <SearchCheck className="h-4 w-4 text-ink-3" aria-hidden="true" />
              <span>Check duplicates</span>
            </button>
          </div>
        </form>
      </SectionCard>
    </div>
  );
}
