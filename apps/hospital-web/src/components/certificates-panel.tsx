"use client";

import { formatDay } from "@/lib/clinic-time";
import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Ban, ShieldCheck, TriangleAlert } from "lucide-react";
import { MotionEnter } from "@/components/motion/motion-enter";
import { CopyButton } from "@/components/ui/copy-button";
import { PrintButton } from "@/components/print-button";

export type CertificateType =
  | "sick_leave"
  | "medical_fitness"
  | "discharge_summary"
  | "vaccination_certificate"
  | "referral_letter";

export type CertificateStatus = "issued" | "revoked";

export type CertificateActionResult = {
  ok: boolean;
  error?: string;
};

/** Shape returned by api_list_patient_certificates (migration 0219). Clinician view only. */
export type CertificateRecord = {
  id: string;
  verification_code: string;
  patient_id: string;
  facility_id: string;
  facility_name: string | null;
  encounter_id: string | null;
  issued_by_name: string | null;
  certificate_type: CertificateType;
  title: string;
  summary_text: string;
  clinical_notes: string | null;
  valid_from: string;
  valid_until: string | null;
  status: CertificateStatus;
  issued_at: string;
  revoked_at: string | null;
  revocation_reason: string | null;
  is_expired: boolean;
};

export const CERTIFICATE_TYPE_LABELS: Record<CertificateType, string> = {
  sick_leave: "Sick leave",
  medical_fitness: "Medical fitness",
  discharge_summary: "Discharge summary",
  vaccination_certificate: "Vaccination certificate",
  referral_letter: "Referral letter",
};

const MIN_REASON_LENGTH = 10;

const BUTTON_BASE =
  "inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border px-3 py-1.5 text-xs font-semibold transition-colors duration-150 disabled:opacity-60";
const BUTTON_NEUTRAL = `${BUTTON_BASE} border-line-strong bg-sunken text-ink-2 hover:bg-hover hover:text-ink`;

const INPUT_CLASS =
  "w-full rounded-[var(--radius-sm)] border border-line-strong bg-sunken px-3 py-2 text-sm text-ink placeholder:text-ink-4 outline-none transition-colors duration-150 focus:border-accent-ink";

type CertificatesPanelProps = {
  certificates: CertificateRecord[];
  revokeCertificateAction: (formData: FormData) => Promise<CertificateActionResult>;
};

export function CertificatesPanel({ certificates, revokeCertificateAction }: CertificatesPanelProps) {
  const active = certificates.filter((c) => c.status === "issued");
  const revoked = certificates.filter((c) => c.status === "revoked");

  return (
    <MotionEnter>
      <section
        aria-labelledby="certificates-panel-title"
        className="rounded-[var(--radius-lg)] border border-line bg-raised p-5 shadow-[var(--lift-sm)]"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="certificates-panel-title" className="text-sm font-semibold text-ink">
            Medical certificates
          </h2>
          <p className="font-mono text-[11px] tabular-nums text-ink-3">
            {active.length} issued · {revoked.length} revoked
          </p>
        </div>

        {certificates.length === 0 ? (
          <p className="mt-4 text-sm text-ink-3">
            No certificates issued for this patient yet. Issue a sick leave or fitness letter from this page.
          </p>
        ) : (
          <div className="mt-4 space-y-6">
            {active.length > 0 && (
              <CertificateGroup
                heading="Issued"
                certificates={active}
                revokeCertificateAction={revokeCertificateAction}
              />
            )}
            {revoked.length > 0 && (
              <CertificateGroup
                heading="Revoked"
                certificates={revoked}
                revokeCertificateAction={revokeCertificateAction}
              />
            )}
          </div>
        )}
      </section>
    </MotionEnter>
  );
}

function CertificateGroup({
  heading,
  certificates,
  revokeCertificateAction,
}: {
  heading: string;
  certificates: CertificateRecord[];
  revokeCertificateAction: CertificatesPanelProps["revokeCertificateAction"];
}) {
  return (
    <div>
      <h3 className="text-xs font-semibold uppercase tracking-[0.06em] text-ink-3">{heading}</h3>
      <ul className="mt-3 space-y-3">
        {certificates.map((cert) => (
          <li key={cert.id}>
            <CertificateItem certificate={cert} revokeCertificateAction={revokeCertificateAction} />
          </li>
        ))}
      </ul>
    </div>
  );
}

function CertificateItem({
  certificate,
  revokeCertificateAction,
}: {
  certificate: CertificateRecord;
  revokeCertificateAction: CertificatesPanelProps["revokeCertificateAction"];
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const isIssued = certificate.status === "issued";

  function handleRevoke(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = reason.trim();
    if (trimmed.length < MIN_REASON_LENGTH) {
      setErrorMessage(`Give a revocation reason of at least ${MIN_REASON_LENGTH} characters.`);
      return;
    }
    setErrorMessage(null);
    const fd = new FormData();
    fd.set("certificateId", certificate.id);
    fd.set("facilityId", certificate.facility_id);
    fd.set("patientId", certificate.patient_id);
    fd.set("revocationReason", trimmed);
    startTransition(async () => {
      const result = await revokeCertificateAction(fd);
      if (!result.ok) {
        setErrorMessage(result.error ?? "Unable to revoke this certificate. Try again.");
        return;
      }
      setReason("");
      router.refresh();
    });
  }

  return (
    <article
      aria-labelledby={`certificate-${certificate.id}-title`}
      className="rounded-[var(--radius-md)] border border-line bg-sunken p-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h4 id={`certificate-${certificate.id}-title`} className="text-sm font-semibold text-ink">
            {certificate.title}
          </h4>
          <p className="mt-0.5 text-xs text-ink-3">{CERTIFICATE_TYPE_LABELS[certificate.certificate_type]}</p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <span
            className={`inline-flex items-center rounded-[var(--radius-sm)] border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.06em] ${
              isIssued
                ? "border-success/35 bg-success-surface text-success"
                : "border-danger/35 bg-danger-surface text-danger"
            }`}
          >
            {isIssued ? "Issued" : "Revoked"}
          </span>
          {isIssued && certificate.is_expired && (
            <span className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] border border-warn/35 bg-warn-surface px-2 py-0.5 text-[10px] font-semibold text-warn">
              <TriangleAlert className="h-3 w-3" aria-hidden="true" />
              Expired
            </span>
          )}
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <code className="rounded-[var(--radius-sm)] border border-line-strong px-2 py-1 font-mono text-xs text-ink">
          {certificate.verification_code}
        </code>
        <span className="print:hidden"><CopyButton value={certificate.verification_code} label="Copy verification code" /></span>
        <Link
          href={`/verify?code=${encodeURIComponent(certificate.verification_code)}`}
          className="print:hidden inline-flex items-center gap-1 rounded-[var(--radius-sm)] border border-line-strong bg-raised px-2.5 py-1 text-xs font-medium text-accent-ink transition-colors hover:bg-hover"
        >
          <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Verify</span>
        </Link>
        {isIssued && (
          <div className="print:hidden">
            <PrintButton label="Print certificate" onlyEnclosing />
          </div>
        )}
      </div>

      <dl className="mt-3 grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
        <div>
          <dt className="text-ink-3">Valid from</dt>
          <dd className="mt-0.5 font-mono tabular-nums text-ink">{certificate.valid_from}</dd>
        </div>
        <div>
          <dt className="text-ink-3">Valid until</dt>
          <dd className="mt-0.5 font-mono tabular-nums text-ink">{certificate.valid_until ?? "Open-ended"}</dd>
        </div>
        <div>
          <dt className="text-ink-3">Issued</dt>
          <dd className="mt-0.5 font-mono tabular-nums text-ink-2">{formatDay(certificate.issued_at)}</dd>
        </div>
        <div>
          <dt className="text-ink-3">Issued by</dt>
          <dd className="mt-0.5 text-ink-2">
            {certificate.issued_by_name ?? "Care team"}
            {certificate.facility_name ? ` · ${certificate.facility_name}` : ""}
          </dd>
        </div>
      </dl>

      <p className="mt-3 text-xs leading-relaxed text-ink-2">{certificate.summary_text}</p>

      {certificate.clinical_notes && (
        <p className="mt-2 rounded-[var(--radius-sm)] border border-line bg-raised px-3 py-2 text-xs text-ink-2 print:hidden">
          <span className="font-semibold text-ink-3">Private clinical notes (not printed on the patient copy): </span>
          {certificate.clinical_notes}
        </p>
      )}

      {!isIssued && certificate.revocation_reason && (
        <p className="mt-3 text-xs text-danger">
          Revoked {(certificate.revoked_at ? formatDay(certificate.revoked_at) : "")}: {certificate.revocation_reason}
        </p>
      )}

      {isIssued && (
        <div className="mt-4 border-t border-line pt-3 print:hidden">
          <details className="group">
            <summary className={`${BUTTON_NEUTRAL} cursor-pointer list-none`}>
              <Ban className="h-3.5 w-3.5" aria-hidden="true" />
              Revoke certificate
            </summary>
            <form onSubmit={handleRevoke} noValidate className="mt-3 space-y-2">
              {errorMessage && (
                <p
                  role="alert"
                  className="rounded-[var(--radius-sm)] border border-danger/45 bg-danger-surface px-3 py-2 text-xs font-medium text-danger"
                >
                  {errorMessage}
                </p>
              )}
              <label htmlFor={`certificate-${certificate.id}-reason`} className="mb-1 block text-xs font-semibold text-ink-2">
                Revocation reason (at least {MIN_REASON_LENGTH} characters)
              </label>
              <textarea
                id={`certificate-${certificate.id}-reason`}
                name="revocationReason"
                rows={2}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className={INPUT_CLASS}
              />
              <button
                type="submit"
                disabled={isPending}
                className={`${BUTTON_BASE} border-danger/45 bg-danger-surface text-danger hover:bg-hover`}
              >
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                Confirm revocation
              </button>
            </form>
          </details>
        </div>
      )}
    </article>
  );
}

