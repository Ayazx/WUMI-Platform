"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { BadgeCheck, Save, X } from "lucide-react";
import {
  CERTIFICATE_TYPE_LABELS,
  type CertificateActionResult,
  type CertificateType,
} from "@/components/certificates-panel";

const CERTIFICATE_TYPES = Object.keys(CERTIFICATE_TYPE_LABELS) as CertificateType[];

const TITLE_MIN = 4;
const TITLE_MAX = 160;
const SUMMARY_MIN = 10;
const SUMMARY_MAX = 2000;

/** Clinic-local calendar date (YYYY-MM-DD) in Asia/Karachi. Only called from user actions, never during render. */
const KARACHI_DATE = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Karachi",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

function karachiToday(): string {
  return KARACHI_DATE.format(new Date());
}

type CertificateModalProps = {
  patientId: string;
  patientName: string;
  facilityId: string;
  encounterId?: string | null;
  issueCertificateAction: (formData: FormData) => Promise<CertificateActionResult>;
};

const INPUT_CLASS =
  "w-full rounded-[var(--radius-sm)] border border-line-strong bg-sunken px-3 py-2 text-sm text-ink placeholder:text-ink-4 outline-none transition-colors duration-150 focus:border-accent-ink";

const LABEL_CLASS = "mb-1 block text-xs font-semibold text-ink-2";

export function CertificateModal({
  patientId,
  patientName,
  facilityId,
  encounterId = null,
  issueCertificateAction,
}: CertificateModalProps) {
  const router = useRouter();
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const typeRef = useRef<HTMLSelectElement | null>(null);

  const [open, setOpen] = useState(false);
  const [certificateType, setCertificateType] = useState<CertificateType>("medical_fitness");
  const [title, setTitle] = useState("");
  const [summaryText, setSummaryText] = useState("");
  const [validFrom, setValidFrom] = useState("");
  const [validUntil, setValidUntil] = useState("");
  const [clinicalNotes, setClinicalNotes] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const resetForm = useCallback(() => {
    setCertificateType("medical_fitness");
    setTitle("");
    setSummaryText("");
    setValidFrom("");
    setValidUntil("");
    setClinicalNotes("");
  }, []);

  const closeModal = useCallback(() => {
    setOpen(false);
    setErrorMessage(null);
    requestAnimationFrame(() => {
      triggerRef.current?.focus();
    });
  }, []);

  useEffect(() => {
    if (!open) return;
    const raf = requestAnimationFrame(() => {
      typeRef.current?.focus();
    });
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        closeModal();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, closeModal]);

  function validate(): string | null {
    const t = title.trim();
    if (t.length < TITLE_MIN || t.length > TITLE_MAX) {
      return `Title must be between ${TITLE_MIN} and ${TITLE_MAX} characters.`;
    }
    const s = summaryText.trim();
    if (s.length < SUMMARY_MIN || s.length > SUMMARY_MAX) {
      return `Summary / attestation must be between ${SUMMARY_MIN} and ${SUMMARY_MAX} characters.`;
    }
    if (!validFrom) return "Choose the date the certificate becomes valid.";
    if (validUntil && validUntil < validFrom) {
      return "The valid-until date cannot be before the valid-from date.";
    }
    return null;
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const problem = validate();
    if (problem) {
      setErrorMessage(problem);
      return;
    }
    setErrorMessage(null);

    const fd = new FormData();
    fd.set("patientId", patientId);
    fd.set("facilityId", facilityId);
    if (encounterId) fd.set("encounterId", encounterId);
    fd.set("certificateType", certificateType);
    fd.set("title", title.trim());
    fd.set("summaryText", summaryText.trim());
    fd.set("validFrom", validFrom);
    if (validUntil) fd.set("validUntil", validUntil);
    if (clinicalNotes.trim()) fd.set("clinicalNotes", clinicalNotes.trim());

    startTransition(async () => {
      const result = await issueCertificateAction(fd);
      if (!result.ok) {
        setErrorMessage(result.error ?? "Unable to issue this certificate. Check your inputs and try again.");
        return;
      }
      setOpen(false);
      resetForm();
      setErrorMessage(null);
      router.refresh();
      requestAnimationFrame(() => {
        triggerRef.current?.focus();
      });
    });
  }

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => {
          setErrorMessage(null);
          setValidFrom(karachiToday());
          setOpen(true);
        }}
        aria-haspopup="dialog"
        aria-expanded={open}
        className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] bg-accent px-3.5 py-2 text-xs font-semibold text-accent-fg shadow-[var(--lift-sm)] transition-colors duration-150 hover:bg-accent-hover"
      >
        <BadgeCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>Issue certificate</span>
      </button>

      {open &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-sunken/80 p-4 backdrop-blur-sm"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) {
                closeModal();
              }
            }}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="certificate-modal-title"
              className="wumi-popover-in max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-[var(--radius-lg)] border border-line-strong bg-raised shadow-[var(--lift-md)]"
            >
              <div className="flex items-center justify-between gap-3 border-b border-line bg-band/70 px-5 py-4">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-8 w-8 items-center justify-center rounded-[var(--radius-sm)] border border-accent-ink/30 bg-accent-surface text-accent-ink">
                    <BadgeCheck className="h-4 w-4" aria-hidden="true" />
                  </div>
                  <div>
                    <h2 id="certificate-modal-title" className="text-sm font-semibold text-ink">
                      Issue certificate
                    </h2>
                    <p className="text-xs text-ink-3">{patientName} · Tamper-evident certificate</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={closeModal}
                  aria-label="Close certificate dialog"
                  className="rounded-[var(--radius-sm)] border border-line bg-surface p-1.5 text-ink-2 transition-colors hover:bg-hover hover:text-ink"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              <form onSubmit={handleSubmit} noValidate className="space-y-4 p-5">
                {errorMessage && (
                  <p
                    role="alert"
                    className="rounded-[var(--radius-sm)] border border-danger/45 bg-danger-surface px-3.5 py-2.5 text-xs font-medium text-danger"
                  >
                    {errorMessage}
                  </p>
                )}

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="cert-type" className={LABEL_CLASS}>
                      Certificate type
                    </label>
                    <select
                      ref={typeRef}
                      id="cert-type"
                      name="certificateType"
                      value={certificateType}
                      onChange={(e) => setCertificateType(e.target.value as CertificateType)}
                      className={INPUT_CLASS}
                    >
                      {CERTIFICATE_TYPES.map((t) => (
                        <option key={t} value={t}>
                          {CERTIFICATE_TYPE_LABELS[t]}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="cert-title" className={LABEL_CLASS}>
                      Title
                    </label>
                    <input
                      id="cert-title"
                      name="title"
                      type="text"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="e.g. Medical fitness for work"
                      className={INPUT_CLASS}
                    />
                  </div>
                </div>

                <div>
                  <div className="mb-1 flex items-center justify-between gap-2">
                    <label htmlFor="cert-summary" className="text-xs font-semibold text-ink-2">
                      Summary / attestation (printed on certificate)
                    </label>
                    <span
                      id="cert-summary-count"
                      className={`font-mono text-[11px] tabular-nums ${
                        summaryText.trim().length >= SUMMARY_MIN ? "text-success" : "text-ink-3"
                      }`}
                    >
                      {summaryText.trim().length} / {SUMMARY_MIN} min chars
                    </span>
                  </div>
                  <textarea
                    id="cert-summary"
                    name="summaryText"
                    rows={3}
                    maxLength={SUMMARY_MAX}
                    value={summaryText}
                    onChange={(e) => setSummaryText(e.target.value)}
                    aria-describedby="cert-summary-count"
                    placeholder="e.g. Patient examined and advised 3 days of medical rest."
                    className={INPUT_CLASS}
                  />
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="cert-valid-from" className={LABEL_CLASS}>
                      Valid from
                    </label>
                    <input
                      id="cert-valid-from"
                      name="validFrom"
                      type="date"
                      value={validFrom}
                      onChange={(e) => setValidFrom(e.target.value)}
                      className={`${INPUT_CLASS} font-mono tabular-nums`}
                    />
                  </div>
                  <div>
                    <label htmlFor="cert-valid-until" className={LABEL_CLASS}>
                      Valid until (optional)
                    </label>
                    <input
                      id="cert-valid-until"
                      name="validUntil"
                      type="date"
                      value={validUntil}
                      onChange={(e) => setValidUntil(e.target.value)}
                      className={`${INPUT_CLASS} font-mono tabular-nums`}
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="cert-notes" className={LABEL_CLASS}>
                    Private clinical notes (optional, never printed)
                  </label>
                  <textarea
                    id="cert-notes"
                    name="clinicalNotes"
                    rows={2}
                    value={clinicalNotes}
                    onChange={(e) => setClinicalNotes(e.target.value)}
                    className={INPUT_CLASS}
                  />
                </div>

                <div className="flex items-center justify-end gap-2 border-t border-line pt-4">
                  <button
                    type="button"
                    onClick={closeModal}
                    className="rounded-[var(--radius-sm)] border border-line-strong bg-sunken px-3.5 py-2 text-xs font-medium text-ink-2 transition-colors hover:bg-hover hover:text-ink"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isPending}
                    className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] bg-accent px-4 py-2 text-xs font-semibold text-accent-fg shadow-[var(--lift-sm)] transition-colors hover:bg-accent-hover disabled:opacity-60"
                  >
                    <Save className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{isPending ? "Issuing…" : "Issue certificate"}</span>
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}

