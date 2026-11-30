"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { SubmitButton } from "@/components/ui/submit-button";
import {
  submitPatientRegistration,
  type RegisterActionState,
} from "./actions";

const initialState: RegisterActionState = {};

export function RegisterForm() {
  const [state, formAction] = useActionState(submitPatientRegistration, initialState);
  const [requestId, setRequestId] = useState(() => crypto.randomUUID());

  const resetForNext = () => {
    setRequestId(crypto.randomUUID());
  };

  return (
    <div>
      {state.status === "registered" && state.patientId && (
        <div
          className="mb-6 max-w-xl rounded-xl border border-success/40 bg-success-surface/30 px-4 py-3 text-sm text-success"
          role="status"
        >
          <p className="font-semibold">Patient registered.</p>
          {state.appId && (
            <p className="mt-1 font-mono text-xs text-ink-2">
              App ID: <strong>{state.appId}</strong>
            </p>
          )}
          {state.claimCode && (
            <p className="mt-1 font-mono text-xs text-ink-2">
              One-time claim code ({state.claimPath ?? "printed_code"}):{" "}
              <strong>{state.claimCode}</strong> — hand this to the patient now; it will not be shown again.
            </p>
          )}
          <div className="mt-2 flex gap-4 text-xs">
            <Link href={`/patients/${state.patientId}`} className="text-accent-ink underline">
              Open patient record →
            </Link>
            <button type="button" onClick={resetForNext} className="text-ink-3 underline">
              New registration key
            </button>
          </div>
        </div>
      )}

      {state.status === "already_active" && state.patientId && (
        <div
          className="mb-6 max-w-xl rounded-xl border border-accent/40 bg-accent-surface/30 px-4 py-3 text-sm text-accent-ink"
          role="status"
        >
          <p className="font-semibold">Patient already active.</p>
          <p className="mt-1 text-xs text-ink-2">
            An active record with this CNIC already exists.
          </p>
          <Link
            href={`/patients/${state.patientId}`}
            className="mt-2 inline-block text-xs underline"
          >
            Open existing patient record →
          </Link>
        </div>
      )}

      {state.error && (
        <p className="mb-4 max-w-xl rounded-lg border border-warn/40 bg-warn-surface/30 px-3 py-2 text-sm text-warn" role="alert">
          {state.error}
        </p>
      )}

      {state.dupes && state.dupes.possible && (
        <div className="mb-6 max-w-xl rounded-xl border border-warn/40 bg-warn-surface/30 px-4 py-3 text-sm text-warn">
          <span className="font-semibold uppercase tracking-wide">
            Possible duplicate ({state.dupes.count}):
          </span>
          {state.dupes.reasons.map((r) => (
            <p key={r} className="mt-1">
              {r}
            </p>
          ))}
          <p className="mt-2 text-xs text-ink-2">
            Review the match above. Click &ldquo;Register anyway&rdquo; to create a new record.
          </p>
        </div>
      )}

      {state.dupes && !state.dupes.possible && (
        <p className="mb-4 max-w-xl text-xs text-ink-3" role="status">
          No possible duplicates found.
        </p>
      )}

      <form action={formAction} className="grid max-w-xl gap-4 rounded-xl border border-line bg-raised p-5">
        <input type="hidden" name="requestId" value={requestId} />
        <input
          type="hidden"
          name="confirmDuplicate"
          value={state.dupes?.possible ? "true" : "false"}
        />
        <div className="grid grid-cols-2 gap-4">
          <label className="grid gap-1 text-xs uppercase tracking-wide text-ink-4">
            Given name
            <input name="givenName" className="rounded-lg border border-line-strong bg-surface px-3 py-2 text-sm" />
          </label>
          <label className="grid gap-1 text-xs uppercase tracking-wide text-ink-4">
            Family name
            <input name="familyName" className="rounded-lg border border-line-strong bg-surface px-3 py-2 text-sm" />
          </label>
        </div>
        <label className="grid gap-1 text-xs uppercase tracking-wide text-ink-4">
          CNIC
          <input
            name="cnic"
            placeholder="33200-1234567-8"
            inputMode="numeric"
            pattern="^\d{13}$|^\d{5}-\d{7}-\d$"
            className="rounded-lg border border-line-strong bg-surface px-3 py-2 text-sm"
          />
        </label>
        <div className="grid grid-cols-2 gap-4">
          <label className="grid gap-1 text-xs uppercase tracking-wide text-ink-4">
            Date of birth
            <input name="birthDate" type="date" className="rounded-lg border border-line-strong bg-surface px-3 py-2 text-sm" />
          </label>
          <label className="grid gap-1 text-xs uppercase tracking-wide text-ink-4">
            Gender
            <select name="gender" className="rounded-lg border border-line-strong bg-surface px-3 py-2 text-sm">
              <option value="">Select…</option>
              <option value="male">Male</option>
              <option value="female">Female</option>
              <option value="other">Other</option>
            </select>
          </label>
        </div>
        <label className="grid gap-1 text-xs uppercase tracking-wide text-ink-4">
          Phone
          <input
            name="phone"
            inputMode="tel"
            placeholder="03001234567 or +923001234567"
            className="rounded-lg border border-line-strong bg-surface px-3 py-2 text-sm"
          />
        </label>
        <label className="grid gap-1 text-xs uppercase tracking-wide text-ink-4">
          Email (optional)
          <input name="email" type="email" className="rounded-lg border border-line-strong bg-surface px-3 py-2 text-sm" />
        </label>
        <div className="flex flex-wrap gap-3">
          <SubmitButton
            name="intent"
            value="register"
            className="rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-white hover:bg-accent-hover"
          >
            {state.dupes?.possible ? "Register anyway" : "Register patient"}
          </SubmitButton>
          <button
            type="submit"
            name="intent"
            value="check_duplicates"
            className="rounded-lg border border-line-strong px-4 py-2 text-sm text-ink-2 hover:bg-surface"
          >
            Check duplicates
          </button>
        </div>
      </form>
    </div>
  );
}
