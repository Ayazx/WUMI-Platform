"use client";

import Link from "next/link";
import { startTransition, useActionState, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Info,
  KeyRound,
  SearchCheck,
  UserPlus,
} from "lucide-react";
import { PrintButton } from "@/components/print-button";
import { WumiLogo } from "@/components/brand/wumi-logo";
import { QrCardScanner } from "@/components/qr-card-scanner";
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
  // Style the caption only: the input inside the label keeps the body font.
  "grid gap-1.5 text-ink-3 [&>span]:font-mono [&>span]:text-[11px] [&>span]:font-semibold [&>span]:uppercase [&>span]:tracking-[0.08em]";

const blankFields = { givenName: "", familyName: "", birthDate: "", cnic: "", gender: "", phone: "", email: "" };

const DUPLICATE_REASON: Record<string, string> = {
  phone_surname_birth_date: "Same phone number, family name and date of birth",
  name_birth_date: "Same full name and date of birth",
};

export function RegisterForm() {
  const [session, setSession] = useState(0);
  return <RegistrationSession key={session} onNew={() => setSession((value) => value + 1)} />;
}

function RegistrationSession({ onNew }: { onNew: () => void }) {
  const [fields, setFields] = useState(blankFields);
  const [reviewedFields, setReviewedFields] = useState("");
  const requestId = useRef("");
  const [state, formAction, pending] = useActionState(async (previous: RegisterActionState, data: FormData) => {
    requestId.current ||= crypto.randomUUID();
    data.set("requestId", requestId.current);
    const sent = JSON.stringify(Object.keys(blankFields).map((key) => String(data.get(key) ?? "")));
    const result = await submitPatientRegistration(previous, data);
    setReviewedFields(sent);
    return result;
  }, initialState);
  const reviewIsCurrent = reviewedFields === JSON.stringify(Object.values(fields));
  const dupes = reviewIsCurrent ? state.dupes : null;
  const finished = state.status === "registered" || state.status === "already_active";

  function field(name: keyof typeof blankFields) {
    return {
      name,
      // The patient's details, not the receptionist's: keep the browser from offering their saved profile.
      autoComplete: "off",
      value: fields[name],
      onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
        const value = event.currentTarget.value;
        setFields((current) => ({ ...current, [name]: value }));
      },
    };
  }
  return (
    <div className="max-w-2xl space-y-5">
      {state.status === "registered" && state.patientId && (
        <div
          className="rounded-[var(--radius-md)] border border-success/35 bg-success-surface px-5 py-4 text-sm text-success shadow-[var(--lift-sm)]"
          role="status"
        >
          <div className="mb-3 hidden print:block"><WumiLogo variant="full" size="sm" monochrome /><h1 className="mt-2 text-lg font-semibold text-ink">Clinic record claim slip</h1></div>
          <div className="flex items-start gap-2.5">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 print:hidden" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <p className="font-semibold">Patient registered.</p>
              {state.appId && (
                <p className="mt-2 font-mono text-xs text-ink-2">
                  App ID: <strong className="text-ink">{state.appId}</strong>
                </p>
              )}
              {state.claimCode && (
                <p className="mt-1.5 rounded-[var(--radius-sm)] border border-success/30 bg-surface/70 px-3 py-2 font-mono text-xs text-ink-2">
                  One-time claim code:{" "}
                  <strong className="text-ink">{state.claimCode}</strong>. To link this record, sign in to your Wumi patient account, open My profile, choose “Link clinic record”, then “Find my clinic record”. Enter your registered CNIC and this code. Your health card is available in the patient portal once the record is linked.
                </p>
              )}
              <div className="mt-3 flex flex-wrap items-center gap-4 text-xs font-medium print:hidden">
                {state.claimCode && <PrintButton label="Print claim slip" />}
                <Link
                  href={`/patients/${state.patientId}`}
                  className="text-accent-ink underline underline-offset-2 hover:text-ink"
                >
                  Open patient record →
                </Link>
                <button
                  type="button"
                  onClick={onNew}
                  className="inline-flex items-center gap-1 text-ink-3 underline underline-offset-2 hover:text-ink"
                >
                  <KeyRound className="h-3 w-3" aria-hidden="true" />
                  <span>Register another patient</span>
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
                Open existing patient record
              </Link>
              <button type="button" onClick={onNew} className="ml-3 rounded-[var(--radius-sm)] px-2 py-1 text-sm underline">Register another patient</button>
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

      {dupes?.possible && (
        <div className="rounded-[var(--radius-md)] border border-warn/35 bg-warn-surface px-5 py-4 text-sm text-warn shadow-[var(--lift-sm)]">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <span className="font-mono text-xs font-semibold uppercase tracking-[0.08em]">
                Possible duplicate: {dupes.count === 1 ? "1 record" : `${dupes.count} records`} at this facility
              </span>
              {dupes.reasons.map((r) => (
                <p key={r} className="mt-1 text-sm">
                  {DUPLICATE_REASON[r] ?? "Some details match an existing record"}
                </p>
              ))}
              <p className="mt-2 text-xs text-ink-2">
                Search for the patient by CNIC or health card and open the existing record. Choose “Register anyway” only if this is a different person.
              </p>
            </div>
          </div>
        </div>
      )}

      {dupes && !dupes.possible && (
        <div
          className="flex items-center gap-2 rounded-[var(--radius-md)] border border-success/35 bg-success-surface px-4 py-2.5 text-xs font-medium text-success"
          role="status"
        >
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>No possible duplicates found.</span>
        </div>
      )}

      {!finished && <div className="flex flex-wrap items-center gap-2 text-sm text-ink-2 print:hidden">
        <span>Already has a Wumi health card?</span>
        <QrCardScanner buttonLabel="Check existing card" />
      </div>}

      {!finished && <SectionCard
        className="print:hidden"
        title="Patient details"
        description="The clinic checks for possible matches before creating a record."
      >
        <form
          // Submit through onSubmit: a form `action` makes React reset the form afterwards, which
          // cleared the controlled Gender select after "Check duplicates" (the next Register failed).
          onSubmit={(event) => {
            event.preventDefault();
            const data = new FormData(event.currentTarget, (event.nativeEvent as SubmitEvent).submitter);
            startTransition(() => formAction(data));
          }}
          className="space-y-6"
        >
          <input type="hidden" name="requestId" value="" />
          <input
            type="hidden"
            name="confirmDuplicate"
            value={dupes?.possible ? "true" : "false"}
          />

          <div className="space-y-4">
            <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-4">
              Identity
            </p>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label className={LABEL_CLASS}>
                <span>Given name</span>
                <input {...field("givenName")} className={INPUT_CLASS} />
              </label>
              <label className={LABEL_CLASS}>
                <span>Family name</span>
                <input {...field("familyName")} className={INPUT_CLASS} />
              </label>
            </div>

            <label className={LABEL_CLASS}>
              <span>CNIC</span>
              <input
                {...field("cnic")}
                placeholder="33200-1234567-8"
                inputMode="numeric"
                pattern="^\d{13}$|^\d{5}-\d{7}-\d$"
                className={`${INPUT_CLASS} font-mono`}
              />
            </label>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label className={LABEL_CLASS}>
                <span>Date of birth</span>
                <input {...field("birthDate")} type="date" className={INPUT_CLASS} />
              </label>
              <label className={LABEL_CLASS}>
                <span>Gender</span>
                <select {...field("gender")} className={INPUT_CLASS}>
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
                  {...field("phone")}
                  inputMode="tel"
                  placeholder="03001234567 or +923001234567"
                  className={INPUT_CLASS}
                />
              </label>
              <label className={LABEL_CLASS}>
                <span>Email (optional)</span>
                <input {...field("email")} type="email" className={INPUT_CLASS} />
              </label>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 border-t border-line pt-5">
            <SubmitButton
              disabled={pending}
              name="intent"
              value="register"
              className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] bg-accent px-4 py-2 text-sm font-semibold text-accent-fg hover:bg-accent-hover"
            >
              <UserPlus className="h-4 w-4" aria-hidden="true" />
              <span>{dupes?.possible ? "Register anyway" : "Register patient"}</span>
            </SubmitButton>
            <button
              type="submit"
              disabled={pending}
              name="intent"
              value="check_duplicates"
              className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-line-strong bg-surface px-4 py-2 text-sm font-medium text-ink-2 transition-colors hover:bg-hover hover:text-ink"
            >
              <SearchCheck className="h-4 w-4 text-ink-3" aria-hidden="true" />
              <span>Check duplicates</span>
            </button>
          </div>
        </form>
      </SectionCard>}
    </div>
  );
}
