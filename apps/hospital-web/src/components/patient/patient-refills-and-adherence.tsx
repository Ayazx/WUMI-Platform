"use client";

import { formatDay } from "@/lib/clinic-time";
import { type RefObject, useRef, useState, useTransition } from "react";
import { ModalSurface } from "@/components/ui/modal-surface";
import { useRouter } from "next/navigation";
import { Activity, Flame, Pill, RotateCcw, Send, X } from "lucide-react";
import { MotionEnter } from "@/components/motion/motion-enter";
import { StatusBadge } from "@/components/ui/status-badge";
import {
  cancelPrescriptionRefillAction,
  logMedicationAdherenceAction,
  requestPrescriptionRefillAction,
} from "@/app/(patient)/patient/medications/actions";

export type RefillStatus = "requested" | "approved" | "declined" | "cancelled";
export type AdherenceStatus = "taken" | "skipped" | "delayed";

/** One row from api_list_prescription_refills (0221 Refill JSON object). */
export type PrescriptionRefillItem = {
  id: string;
  medication_request_id: string;
  patient_id: string;
  patient_name: string | null;
  facility_id: string;
  facility_name: string | null;
  medication_name: string | null;
  dose_summary: string | null;
  refills_allowed: number | null;
  status: RefillStatus;
  patient_note: string | null;
  decision_note: string | null;
  requested_by: string;
  requested_by_name: string | null;
  reviewed_by: string | null;
  reviewed_by_name: string | null;
  reviewed_at: string | null;
  created_at: string;
  updated_at: string;
};

/** Shape returned by api_get_medication_adherence_summary (0221). */
export type MedicationAdherenceSummary = {
  patient_id: string;
  window_days: number;
  total_logs: number;
  taken_count: number;
  skipped_count: number;
  delayed_count: number;
  adherence_rate_pct: number;
  current_streak_days: number;
  per_medication: {
    medication_request_id: string;
    medication_name: string;
    total_logs: number;
    taken_count: number;
    skipped_count: number;
    delayed_count: number;
    adherence_rate_pct: number;
    last_logged_at: string | null;
    last_status: AdherenceStatus | null;
  }[];
  recent_logs: {
    id: string;
    medication_request_id: string;
    medication_name: string;
    status: AdherenceStatus;
    taken_at: string;
    note: string | null;
  }[];
};

export type ActiveMedication = {
  id: string;
  name: string;
  doseSummary?: string | null;
  refillsAllowed?: number | null;
  issued?: string;
  /** False for a fully dispensed course still being taken: doses can be logged, refills cannot. */
  refillable?: boolean;
};

type Notice = { tone: "ok" | "error"; text: string };

type PatientRefillsAndAdherenceProps = {
  activeMedications: ActiveMedication[];
  refills: PrescriptionRefillItem[];
  adherence: MedicationAdherenceSummary | null;
  refillsUnavailable: boolean;
  medicationUnavailable: boolean;
};

const INPUT_CLASS =
  "w-full rounded-[var(--radius-sm)] border border-line-strong bg-sunken px-3 py-2 text-sm text-ink placeholder:text-ink-4 transition-colors duration-150 focus:border-accent-ink";

const BUTTON_NEUTRAL =
  "inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-line-strong bg-sunken px-3 py-1.5 text-xs font-semibold text-ink-2 transition-colors duration-150 hover:bg-hover hover:text-ink disabled:opacity-60";

const BUTTON_PRIMARY =
  "inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] bg-accent px-3.5 py-2 text-xs font-semibold text-accent-fg shadow-[var(--lift-sm)] transition-colors duration-150 hover:bg-accent-hover disabled:opacity-60";

const BUTTON_DANGER =
  "inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-danger/45 bg-danger-surface px-3 py-1.5 text-xs font-semibold text-danger transition-colors duration-150 hover:bg-hover disabled:opacity-60";

const CHECK_IN_LABELS: Record<AdherenceStatus, string> = {
  taken: "Log taken",
  skipped: "Skipped",
  delayed: "Delayed",
};

const CHECK_IN_ORDER: AdherenceStatus[] = ["taken", "skipped", "delayed"];

export function PatientRefillsAndAdherence(
  props: PatientRefillsAndAdherenceProps,
) {
  return (
    <MotionEnter>
      <div className="space-y-5">
        <PrescriptionRefillsCard {...props} />
        <AdherencePulseCard adherence={props.adherence} />
      </div>
    </MotionEnter>
  );
}

function AdherencePulseCard({
  adherence,
}: {
  adherence: MedicationAdherenceSummary | null;
}) {
  const rate = adherence?.adherence_rate_pct ?? 0;
  const streak = adherence?.current_streak_days ?? 0;

  return (
    <section
      aria-labelledby="adherence-pulse-title"
      className="rounded-[var(--radius-lg)] border border-line bg-raised p-5 shadow-[var(--lift-sm)]"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Activity className="h-4 w-4 text-accent-ink" aria-hidden="true" />
          <h2
            id="adherence-pulse-title"
            className="text-sm font-semibold text-ink"
          >
            Adherence pulse
          </h2>
        </div>
        {adherence && (
          <span className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-warn/35 bg-warn-surface px-2.5 py-1 font-mono text-[11px] font-semibold tabular-nums text-warn">
            <Flame className="h-3.5 w-3.5" aria-hidden="true" />
            {streak} day streak
          </span>
        )}
      </div>

      {adherence === null ? (
        <p className="mt-4 text-sm text-ink-3">
          Your dose summary is unavailable. Refresh to try again.
        </p>
      ) : (
        <div className="mt-4 flex flex-wrap items-end gap-6">
          <div>
            <p className="text-xs text-ink-3">Last 30 days</p>
            <p className="font-mono text-3xl font-semibold tabular-nums text-ink">
              {rate}%
            </p>
          </div>
          <dl className="grid grid-cols-3 gap-4 text-xs">
            <div>
              <dt className="text-ink-3">Taken</dt>
              <dd className="font-mono tabular-nums text-success">
                {adherence.taken_count}
              </dd>
            </div>
            <div>
              <dt className="text-ink-3">Delayed</dt>
              <dd className="font-mono tabular-nums text-warn">
                {adherence.delayed_count}
              </dd>
            </div>
            <div>
              <dt className="text-ink-3">Skipped</dt>
              <dd className="font-mono tabular-nums text-danger">
                {adherence.skipped_count}
              </dd>
            </div>
          </dl>
        </div>
      )}
    </section>
  );
}

function PrescriptionRefillsCard({
  activeMedications,
  refills,
  refillsUnavailable,
  medicationUnavailable,
}: PatientRefillsAndAdherenceProps) {
  const [isPending, startTransition] = useTransition();
  const router = useRouter();
  const [requestFor, setRequestFor] = useState<ActiveMedication | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [cancelPending, startCancel] = useTransition();
  const returnFocusRef = useRef<HTMLElement | null>(null);

  const openRequestIds = new Set(
    refills
      .filter((r) => r.status === "requested")
      .map((r) => r.medication_request_id),
  );

  function logCheckIn(med: ActiveMedication, status: AdherenceStatus) {
    setNotice(null);
    const fd = new FormData();
    fd.set("medicationRequestId", med.id);
    fd.set("status", status);
    startTransition(async () => {
      const result = await logMedicationAdherenceAction(null, fd);
      if (!result.ok) {
        setNotice({
          tone: "error",
          text: result.error ?? "Unable to save this check-in. Try again.",
        });
        return;
      }
      setNotice({
        tone: "ok",
        text: `Check-in saved: ${med.name} marked ${CHECK_IN_LABELS[status].replace("Log ", "").toLowerCase()}.`,
      });
      router.refresh();
    });
  }

  function openRequest(med: ActiveMedication, trigger: HTMLElement) {
    setNotice(null);
    returnFocusRef.current = trigger;
    setRequestFor(med);
  }

  function closeRequest() {
    setRequestFor(null);
  }

  function handleSent(message: string) {
    closeRequest();
    setNotice({ tone: "ok", text: message });
    router.refresh();
  }

  function cancelRequest(refillId: string) {
    setNotice(null);
    const fd = new FormData();
    fd.set("refillRequestId", refillId);
    startCancel(async () => {
      const result = await cancelPrescriptionRefillAction(null, fd);
      if (!result.ok) {
        setNotice({
          tone: "error",
          text: result.error ?? "Unable to cancel this request. Try again.",
        });
        return;
      }
      setNotice({
        tone: "ok",
        text: result.message ?? "Refill request cancelled.",
      });
      router.refresh();
    });
  }

  return (
    <section
      aria-labelledby="prescription-refills-title"
      className="rounded-[var(--radius-lg)] border border-line bg-raised p-5 shadow-[var(--lift-sm)]"
    >
      <div className="flex items-center gap-2.5">
        <Pill className="h-4 w-4 text-accent-ink" aria-hidden="true" />
        <h2
          id="prescription-refills-title"
          className="text-sm font-semibold text-ink"
        >
          Current prescriptions
        </h2>
      </div>

      <div className="mt-4">
        {medicationUnavailable ? (
          <p className="text-sm text-ink-2">
            Your current prescriptions could not be loaded.
          </p>
        ) : activeMedications.length === 0 ? (
          <p className="mt-3 text-sm text-ink-3">
            You have no active prescriptions.
          </p>
        ) : (
          <ul className="mt-3 space-y-3">
            {activeMedications.map((med) => {
              const alreadyOpen = openRequestIds.has(med.id);
              return (
                <li
                  key={med.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-md)] border border-line bg-sunken p-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-ink">{med.name}</p>
                    <p className="mt-0.5 text-xs text-ink-3">
                      {med.doseSummary ?? "Dose not recorded"}
                      {med.refillsAllowed != null && (
                        <span className="font-mono tabular-nums">
                          {" "}
                          · {med.refillsAllowed} {med.refillsAllowed === 1 ? "refill" : "refills"} allowed
                        </span>
                      )}
                    </p>
                    {med.issued && (
                      <p className="mt-1 text-xs text-ink-3">
                        Prescribed {med.issued}
                      </p>
                    )}
                  </div>
                  <div className="flex w-full flex-wrap items-center gap-2">
                    <span className="w-full text-xs text-ink-2">
                      Log a dose
                    </span>
                    {CHECK_IN_ORDER.map((status) => (
                      <button
                        key={status}
                        type="button"
                        disabled={isPending}
                        aria-label={`${CHECK_IN_LABELS[status]} for ${med.name}`}
                        onClick={() => logCheckIn(med, status)}
                        className={BUTTON_NEUTRAL}
                      >
                        {CHECK_IN_LABELS[status]}
                      </button>
                    ))}
                    {med.refillable !== false && <button
                      type="button"
                      disabled={alreadyOpen || refillsUnavailable}
                      onClick={(e) => openRequest(med, e.currentTarget)}
                      className={BUTTON_PRIMARY}
                    >
                      <Send className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>
                        {refillsUnavailable
                          ? "Refill status unavailable"
                          : alreadyOpen
                            ? "Refill pending"
                            : "Request refill"}
                      </span>
                    </button>}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <div className="mt-5 border-t border-line pt-4">
        <h3 className="text-xs font-semibold uppercase tracking-[0.06em] text-ink-3">
          Refill history
        </h3>
        {refillsUnavailable ? (
          <p className="mt-3 text-sm text-ink-2">
            Refill history could not be loaded.
          </p>
        ) : refills.length === 0 ? (
          <p className="mt-3 text-sm text-ink-3">No refill requests yet.</p>
        ) : (
          <ul className="mt-3 space-y-3">
            {refills.map((r) => (
              <li
                key={r.id}
                className="rounded-[var(--radius-md)] border border-line bg-sunken p-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-ink">
                      {r.medication_name ?? "Prescription"}
                    </p>
                    <p className="mt-0.5 font-mono text-[11px] tabular-nums text-ink-3">
                      Requested {formatDay(r.created_at)}
                    </p>
                  </div>
                  <StatusBadge status={r.status} />
                </div>
                {r.patient_note && (
                  <p className="mt-2 break-words text-xs text-ink-2">
                    Your note: {r.patient_note}
                  </p>
                )}
                {r.decision_note && (
                  <p className="mt-2 break-words text-xs text-ink-2">
                    Clinic note: {r.decision_note}
                  </p>
                )}
                {r.status === "requested" && (
                  <div className="mt-3">
                    <button
                      type="button"
                      disabled={cancelPending}
                      onClick={() => cancelRequest(r.id)}
                      className={BUTTON_DANGER}
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      Cancel request
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      {notice && (
        <p
          role={notice.tone === "error" ? "alert" : "status"}
          className={`mt-4 rounded-[var(--radius-sm)] border px-3 py-2 text-xs font-medium ${
            notice.tone === "error"
              ? "border-danger/45 bg-danger-surface text-danger"
              : "border-success/35 bg-success-surface text-success"
          }`}
        >
          {notice.text}
        </p>
      )}

      {requestFor && (
        <RequestRefillModal
          triggerRef={returnFocusRef}
          medication={requestFor}
          onClose={closeRequest}
          onSent={handleSent}
        />
      )}
    </section>
  );
}

function RequestRefillModal({
  triggerRef,
  medication,
  onClose,
  onSent,
}: {
  triggerRef: RefObject<HTMLElement | null>;
  medication: ActiveMedication;
  onClose: () => void;
  onSent: (message: string) => void;
}) {
  const textRef = useRef<HTMLTextAreaElement | null>(null);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = note.trim();
    if (trimmed.length > 500) {
      setError("Keep the note to 500 characters or fewer.");
      return;
    }
    setError(null);
    const fd = new FormData();
    fd.set("medicationRequestId", medication.id);
    if (trimmed) fd.set("patientNote", trimmed);

    startTransition(async () => {
      const result = await requestPrescriptionRefillAction(null, fd);
      if (!result.ok) {
        setError(
          result.error ?? "Unable to send this refill request. Try again.",
        );
        return;
      }
      onSent(result.message ?? "Refill requested.");
    });
  }

  return (
    <ModalSurface
      label="Request refill"
      onClose={onClose}
      triggerRef={triggerRef}
      initialFocusRef={textRef}
      className="max-w-md"
    >
      <div className="flex items-center justify-between gap-3 border-b border-line bg-band/70 px-5 py-4">
        <div>
          <h2
            id="refill-modal-title"
            className="text-sm font-semibold text-ink"
          >
            Request refill
          </h2>
          <p className="text-xs text-ink-3">{medication.name}</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close refill dialog"
          className="rounded-[var(--radius-sm)] border border-line bg-surface p-1.5 text-ink-2 transition-colors hover:bg-hover hover:text-ink"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <form onSubmit={handleSubmit} noValidate className="space-y-4 p-5">
        {error && (
          <p
            role="alert"
            className="rounded-[var(--radius-sm)] border border-danger/45 bg-danger-surface px-3.5 py-2.5 text-xs font-medium text-danger"
          >
            {error}
          </p>
        )}
        <div>
          <div className="mb-1 flex items-center justify-between gap-2">
            <label
              htmlFor="refill-patient-note"
              className="text-xs font-semibold text-ink-2"
            >
              Note for your clinic (optional)
            </label>
            <span
              id="refill-note-count"
              className="font-mono text-[11px] tabular-nums text-ink-3"
            >
              {note.trim().length} / 500
            </span>
          </div>
          <textarea
            ref={textRef}
            id="refill-patient-note"
            name="patientNote"
            rows={3}
            maxLength={500}
            aria-describedby="refill-note-count"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="e.g. Running low, about 3 days left"
            className={INPUT_CLASS}
          />
        </div>
        <div className="flex items-center justify-end gap-2 border-t border-line pt-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-[var(--radius-sm)] border border-line-strong bg-sunken px-3.5 py-2 text-xs font-medium text-ink-2 transition-colors hover:bg-hover hover:text-ink"
          >
            Cancel
          </button>
          <button type="submit" disabled={isPending} className={BUTTON_PRIMARY}>
            <Send className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{isPending ? "Sending…" : "Send refill request"}</span>
          </button>
        </div>
      </form>
    </ModalSurface>
  );
}
