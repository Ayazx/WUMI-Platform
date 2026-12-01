"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { Send, Stethoscope, X } from "lucide-react";

export type ClinicalReferralActionResult = {
  ok: boolean;
  error?: string;
};

type ClinicalReferralModalProps = {
  patientId: string;
  patientName: string;
  encounterId?: string | null;
  facilities?: { id: string; name: string }[];
  createReferralAction: (formData: FormData) => Promise<ClinicalReferralActionResult>;
};

const SPECIALTY_OPTIONS = [
  "Cardiology",
  "Endocrinology",
  "Neurology",
  "Ophthalmology",
  "Orthopedics",
  "Pulmonology",
  "Nephrology",
  "General Surgery",
  "Other",
] as const;

const INPUT_CLASS =
  "w-full rounded-[var(--radius-sm)] border border-line-strong bg-sunken px-3 py-2 text-sm text-ink placeholder:text-ink-4 outline-none transition-colors duration-150 focus:border-accent-ink";

export function ClinicalReferralModal({
  patientId,
  patientName,
  encounterId,
  facilities = [],
  createReferralAction,
}: ClinicalReferralModalProps) {
  const router = useRouter();
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const specialtyRef = useRef<HTMLSelectElement | null>(null);

  const [open, setOpen] = useState(false);
  const [specialty, setSpecialty] = useState<string>("Cardiology");
  const [customSpecialty, setCustomSpecialty] = useState("");
  const [priority, setPriority] = useState<"routine" | "urgent" | "stat">("routine");
  const [toFacilityId, setToFacilityId] = useState("");
  const [reasonText, setReasonText] = useState("");
  const [clinicalNotes, setClinicalNotes] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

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
      specialtyRef.current?.focus();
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

  const resolvedSpecialty =
    specialty === "Other" ? customSpecialty.trim() : specialty;
  const trimmedReasonLen = reasonText.trim().length;

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    if (!resolvedSpecialty) {
      setErrorMessage("Please enter a target specialty.");
      return;
    }
    if (trimmedReasonLen < 10) {
      setErrorMessage(
        "Clinical indication must be at least 10 characters so the receiving specialist has context.",
      );
      return;
    }

    const fd = new FormData();
    fd.set("patientId", patientId);
    if (encounterId) fd.set("encounterId", encounterId);
    fd.set("targetSpecialty", resolvedSpecialty);
    fd.set("priority", priority);
    if (toFacilityId) fd.set("toFacilityId", toFacilityId);
    fd.set("reasonText", reasonText.trim());
    if (clinicalNotes.trim()) fd.set("clinicalNotes", clinicalNotes.trim());

    startTransition(async () => {
      const result = await createReferralAction(fd);
      if (!result.ok) {
        setErrorMessage(
          result.error ?? "Unable to create specialist referral. Check your inputs and try again.",
        );
        return;
      }
      setOpen(false);
      setReasonText("");
      setClinicalNotes("");
      setCustomSpecialty("");
      setPriority("routine");
      setToFacilityId("");
      setErrorMessage(null);
      router.replace(`/patients/${patientId}?ok=referral_created`);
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
          setOpen(true);
        }}
        aria-haspopup="dialog"
        aria-expanded={open}
        className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-accent-ink/40 bg-accent-surface px-3.5 py-2 text-xs font-semibold text-accent-ink transition-colors duration-150 hover:bg-hover"
      >
        <Stethoscope className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>Refer to specialist</span>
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
              aria-labelledby="clinical-referral-modal-title"
              className="wumi-popover-in w-full max-w-lg overflow-hidden rounded-[var(--radius-lg)] border border-line-strong bg-raised shadow-[var(--lift-md)]"
            >
              <div className="flex items-center justify-between gap-3 border-b border-line bg-band/70 px-5 py-4">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-8 w-8 items-center justify-center rounded-[var(--radius-sm)] border border-accent-ink/30 bg-accent-surface text-accent-ink">
                    <Stethoscope className="h-4 w-4" aria-hidden="true" />
                  </div>
                  <div>
                    <h2
                      id="clinical-referral-modal-title"
                      className="text-sm font-semibold text-ink"
                    >
                      Refer to specialist
                    </h2>
                    <p className="text-xs text-ink-3">
                      {patientName} · Audited clinical referral
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={closeModal}
                  aria-label="Close specialist referral dialog"
                  className="rounded-[var(--radius-sm)] border border-line bg-surface p-1.5 text-ink-2 transition-colors hover:bg-hover hover:text-ink"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              <form onSubmit={handleSubmit} className="space-y-4 p-5">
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
                    <label
                      htmlFor="referral-specialty"
                      className="mb-1 block text-xs font-semibold text-ink-2"
                    >
                      Target specialty
                    </label>
                    <select
                      ref={specialtyRef}
                      id="referral-specialty"
                      name="targetSpecialty"
                      value={specialty}
                      onChange={(e) => setSpecialty(e.target.value)}
                      className={INPUT_CLASS}
                    >
                      {SPECIALTY_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="referral-priority"
                      className="mb-1 block text-xs font-semibold text-ink-2"
                    >
                      Priority
                    </label>
                    <select
                      id="referral-priority"
                      name="priority"
                      value={priority}
                      onChange={(e) =>
                        setPriority(e.target.value as "routine" | "urgent" | "stat")
                      }
                      className={INPUT_CLASS}
                    >
                      <option value="routine">Routine</option>
                      <option value="urgent">Urgent</option>
                      <option value="stat">STAT (Immediate)</option>
                    </select>
                  </div>
                </div>

                {specialty === "Other" && (
                  <div>
                    <label
                      htmlFor="referral-custom-specialty"
                      className="mb-1 block text-xs font-semibold text-ink-2"
                    >
                      Specify specialty
                    </label>
                    <input
                      id="referral-custom-specialty"
                      type="text"
                      required
                      value={customSpecialty}
                      onChange={(e) => setCustomSpecialty(e.target.value)}
                      placeholder="e.g. Dermatology, Gastroenterology…"
                      className={INPUT_CLASS}
                    />
                  </div>
                )}

                {facilities.length > 0 && (
                  <div>
                    <label
                      htmlFor="referral-to-facility"
                      className="mb-1 block text-xs font-semibold text-ink-2"
                    >
                      Receiving facility (optional)
                    </label>
                    <select
                      id="referral-to-facility"
                      name="toFacilityId"
                      value={toFacilityId}
                      onChange={(e) => setToFacilityId(e.target.value)}
                      className={INPUT_CLASS}
                    >
                      <option value="">Open specialty referral (any facility)</option>
                      {facilities.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div>
                  <div className="mb-1 flex items-center justify-between gap-2">
                    <label
                      htmlFor="referral-reason"
                      className="text-xs font-semibold text-ink-2"
                    >
                      Clinical indication
                    </label>
                    <span
                      className={`font-mono text-[11px] tabular-nums ${
                        trimmedReasonLen >= 10 ? "text-success" : "text-ink-3"
                      }`}
                    >
                      {trimmedReasonLen} / 10 min chars
                    </span>
                  </div>
                  <textarea
                    id="referral-reason"
                    name="reasonText"
                    rows={3}
                    required
                    minLength={10}
                    value={reasonText}
                    onChange={(e) => setReasonText(e.target.value)}
                    placeholder="Summarize chief complaint, exam findings, and reason for specialist evaluation…"
                    className={INPUT_CLASS}
                  />
                </div>

                <div>
                  <label
                    htmlFor="referral-notes"
                    className="mb-1 block text-xs font-semibold text-ink-2"
                  >
                    Clinical notes (optional)
                  </label>
                  <textarea
                    id="referral-notes"
                    name="clinicalNotes"
                    rows={2}
                    value={clinicalNotes}
                    onChange={(e) => setClinicalNotes(e.target.value)}
                    placeholder="Relevant labs, current therapy, or handover instructions…"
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
                    <Send className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{isPending ? "Creating referral…" : "Create referral"}</span>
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
