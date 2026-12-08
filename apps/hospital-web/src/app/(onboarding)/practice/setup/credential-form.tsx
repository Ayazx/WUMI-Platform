"use client";

import { startTransition, useActionState, useState } from "react";
import { refusal } from "@/lib/errors";
import {
  buildVerificationPayload,
  MAX_SPECIALTIES,
  REGISTRATION_CATEGORIES,
  type PracticeType,
} from "@/lib/practitioner-onboarding";
import { useHydrated } from "@/lib/use-hydrated";
import { submitVerification, type CredentialState } from "./actions";
import type { PractitionerDraft, Specialty } from "./data";
import { UploadField } from "./upload-field";

const field =
  "w-full rounded-[var(--radius-sm)] border border-line-strong bg-sunken px-3 py-2 text-sm text-ink outline-none focus:border-accent-ink";
const label = "mb-1.5 block text-xs font-medium text-ink-2";
const initial: CredentialState = { error: null };

/**
 * Submitted with onSubmit + startTransition (not <form action>) so a refusal keeps every typed
 * value and upload on screen; the pure payload builder runs first so most mistakes never leave the browser.
 */
export function CredentialForm({
  practiceType,
  specialties,
  requestId,
  draft,
}: {
  practiceType: PracticeType;
  specialties: Specialty[];
  requestId: string;
  draft?: PractitionerDraft | null;
}) {
  const [state, dispatch, pending] = useActionState(submitVerification, initial);
  const [localError, setLocalError] = useState<string | null>(null);
  const claims = draft?.specialty_claims ?? [];
  const [rows, setRows] = useState(Math.max(1, Math.min(claims.length, MAX_SPECIALTIES)));
  // Earlier uploads come back only when the server can accept them again (needs_info).
  const kept = new Set((draft?.documents ?? []).map((d) => d.id));
  const keptOf = (kind: string) => draft?.documents.find((d) => d.kind === kind)?.id;
  const hydrated = useHydrated();
  const error = localError ?? state.error;

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        const formData = new FormData(event.currentTarget);
        const built = buildVerificationPayload(Object.fromEntries(formData) as Record<string, string>);
        if ("error" in built) return setLocalError(refusal(built.error));
        setLocalError(null);
        startTransition(() => dispatch(formData));
      }}
      className="space-y-8"
    >
      <input type="hidden" name="practice_type" value={practiceType} />
      <input type="hidden" name="requestId" value={requestId} />

      <fieldset className="space-y-4">
        <legend className="text-base font-semibold text-ink">Your PMDC registration</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="pmdc-no" className={label}>PMDC registration number</label>
            <input id="pmdc-no" name="pmdc_registration_no" defaultValue={draft?.pmdc_registration_no ?? ""} required autoComplete="off" placeholder="For example 12345-P" className={field} />
          </div>
          <div>
            <label htmlFor="pmdc-category" className={label}>Registration type</label>
            <select id="pmdc-category" name="registration_category" required defaultValue={draft?.registration_category ?? "full"} className={field}>
              {REGISTRATION_CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="pmdc-name" className={label}>Your name, exactly as on the register</label>
            <input id="pmdc-name" name="name_on_register" defaultValue={draft?.name_on_register ?? ""} required minLength={3} autoComplete="name" className={field} />
          </div>
          <div>
            <label htmlFor="pmdc-father" className={label}>Father&apos;s name, as on the register</label>
            <input id="pmdc-father" name="father_name_on_register" defaultValue={draft?.father_name_on_register ?? ""} minLength={3} autoComplete="off" className={field} />
          </div>
          <div>
            <label htmlFor="cnic" className={label}>CNIC number</label>
            <input id="cnic" name="cnic" required inputMode="numeric" autoComplete="off" placeholder="00000-0000000-0" aria-describedby="cnic-help" className={field} />
            <p id="cnic-help" className="mt-1 text-xs text-ink-3">Used once to check your identity. Wumi keeps only a one-way fingerprint, never the number.</p>
          </div>
        </div>
      </fieldset>

      <fieldset className="space-y-4">
        <legend className="text-base font-semibold text-ink">Your specialty</legend>
        <p className="text-sm text-ink-3">
          Add each PMDC-registered specialty you practise, with the postgraduate qualification behind it. Patients find you by these.
        </p>
        {Array.from({ length: rows }, (_, i) => (
          <div key={i} className="grid gap-4 rounded-[var(--radius-md)] border border-line bg-sunken/40 p-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label htmlFor={`spec-${i}`} className={label}>Specialty {i + 1}</label>
              <select id={`spec-${i}`} name={`specialty_${i}_code`} required={i === 0} defaultValue={claims[i]?.code ?? ""} className={field}>
                <option value="">{i === 0 ? "Choose your specialty" : "No other specialty"}</option>
                {specialties.map((s) => <option key={s.code} value={s.code}>{s.display}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor={`spec-${i}-degree`} className={label}>Qualification (for example FCPS, MS, MDS)</label>
              <input id={`spec-${i}-degree`} name={`specialty_${i}_degree`} defaultValue={claims[i]?.qualification?.degree ?? ""} className={field} />
            </div>
            <div>
              <label htmlFor={`spec-${i}-inst`} className={label}>Awarding body or institution</label>
              <input id={`spec-${i}-inst`} name={`specialty_${i}_institution`} defaultValue={claims[i]?.qualification?.institution ?? ""} className={field} />
            </div>
            <div>
              <label htmlFor={`spec-${i}-year`} className={label}>Year awarded</label>
              <input id={`spec-${i}-year`} name={`specialty_${i}_year`} defaultValue={claims[i]?.qualification?.year ?? ""} inputMode="numeric" maxLength={4} className={field} />
            </div>
            <UploadField kind="specialty_certificate" name={`specialty_${i}_certificate`} label="Qualification certificate" required={i === 0}
              initialId={claims[i] && kept.has(claims[i].certificate_document_id) ? claims[i].certificate_document_id : undefined} />
          </div>
        ))}
        {rows < MAX_SPECIALTIES && (
          <button type="button" onClick={() => setRows(rows + 1)} className="text-sm font-medium text-accent-ink hover:underline">
            Add another specialty
          </button>
        )}
      </fieldset>

      <fieldset className="space-y-4">
        <legend className="text-base font-semibold text-ink">Documents</legend>
        <p className="text-sm text-ink-3">PDF, JPEG, PNG or WebP, up to 10 MB each. Only you and the Wumi reviewers can open them.</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <UploadField kind="pmdc_certificate" name="doc_pmdc_certificate" initialId={keptOf("pmdc_certificate")} label="PMDC registration certificate" required />
          <UploadField kind="degree" name="doc_degree" initialId={keptOf("degree")} label={practiceType === "dental" ? "BDS degree" : "MBBS degree"} required />
          <UploadField kind="cnic_front" name="doc_cnic_front" initialId={keptOf("cnic_front")} label="CNIC front" hint="Optional, but it speeds up the check." />
          <UploadField kind="cnic_back" name="doc_cnic_back" initialId={keptOf("cnic_back")} label="CNIC back" hint="Optional." />
          <UploadField kind="practice_photo" name="doc_practice_photo" initialId={keptOf("practice_photo")} label="Photo of your practice" hint="Optional." />
        </div>
      </fieldset>

      {error && (
        <p role="alert" className="rounded-[var(--radius-sm)] border border-danger/40 bg-danger-surface px-3.5 py-2.5 text-sm text-danger">{error}</p>
      )}
      <button
        type="submit"
        disabled={pending || !hydrated}
        className="rounded-[var(--radius-sm)] bg-accent px-5 py-2.5 text-sm font-semibold text-accent-fg hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-50"
      >
        {pending ? "Sending…" : "Send for verification"}
      </button>
    </form>
  );
}
