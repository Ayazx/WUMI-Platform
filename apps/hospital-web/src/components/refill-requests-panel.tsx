"use client";

import { formatDay } from "@/lib/clinic-time";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CheckCheck, ClipboardList, Ban } from "lucide-react";
import { MotionEnter } from "@/components/motion/motion-enter";
import { StatusBadge } from "@/components/ui/status-badge";
import type { PrescriptionRefillItem, RefillStatus } from "@/components/patient/patient-refills-and-adherence";

export type RefillReviewResult = {
  ok: boolean;
  error?: string;
  message?: string;
};

export type RefillRequestsPanelProps = {
  facilityId: string;
  refills: PrescriptionRefillItem[];
  canReview: boolean;
  onReviewAction: (prevState: RefillReviewResult | null, formData: FormData) => Promise<RefillReviewResult>;
};

const MIN_DECLINE_NOTE = 5;
const DECISION_NOTE_MAX = 500;

const INPUT_CLASS =
  "w-full rounded-[var(--radius-sm)] border border-line-strong bg-sunken px-3 py-2 text-sm text-ink placeholder:text-ink-4 transition-colors duration-150 focus:border-accent-ink";

const BUTTON_APPROVE =
  "inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] bg-accent px-3.5 py-2 text-xs font-semibold text-accent-fg shadow-[var(--lift-sm)] transition-colors duration-150 hover:bg-accent-hover disabled:opacity-60";

const BUTTON_DECLINE =
  "inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-danger/45 bg-danger-surface px-3.5 py-2 text-xs font-semibold text-danger transition-colors duration-150 hover:bg-hover disabled:opacity-60";

export function RefillRequestsPanel({ facilityId, refills, canReview, onReviewAction }: RefillRequestsPanelProps) {
  const [notice, setNotice] = useState<string | null>(null);
  const open = refills
    .filter((r) => r.status === "requested")
    .sort((a, b) => a.created_at.localeCompare(b.created_at));
  const recent = refills
    .filter((r) => r.status !== "requested")
    .sort((a, b) => b.updated_at.localeCompare(a.updated_at));

  return (
    <MotionEnter>
      <section
        aria-labelledby="refill-queue-title"
        className="rounded-[var(--radius-lg)] border border-line bg-raised p-5 shadow-[var(--lift-sm)]"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <ClipboardList className="h-4 w-4 text-accent-ink" aria-hidden="true" />
            <h2 id="refill-queue-title" className="text-sm font-semibold text-ink">
              Refill requests awaiting review
            </h2>
          </div>
          <p className="font-mono text-[11px] tabular-nums text-ink-3">{open.length} waiting</p>
        </div>

        {notice && (
          <p
            role="status"
            className="mt-4 rounded-[var(--radius-sm)] border border-success/35 bg-success-surface px-3 py-2 text-xs font-medium text-success"
          >
            {notice}
          </p>
        )}

        {open.length === 0 ? (
          <p className="mt-4 text-sm text-ink-3">No refill requests waiting for review.</p>
        ) : (
          <ul className="mt-4 space-y-3">
            {open.map((r) => (
              <li key={r.id}>
                <RefillQueueItem
                  refill={r}
                  facilityId={facilityId}
                  canReview={canReview}
                  onReviewAction={onReviewAction}
                  onReviewed={setNotice}
                />
              </li>
            ))}
          </ul>
        )}

        {recent.length > 0 && (
          <details className="group mt-5 border-t border-line pt-4">
            <summary className="cursor-pointer list-none text-xs font-semibold text-ink-2 hover:text-ink [&::-webkit-details-marker]:hidden">
              Recent decisions <span className="font-mono tabular-nums text-ink-3">({recent.length})</span>
            </summary>
            <ul className="mt-3 space-y-2">
              {recent.map((r) => (
                <li
                  key={r.id}
                  className="flex flex-wrap items-start justify-between gap-2 rounded-[var(--radius-sm)] border border-line bg-sunken px-3 py-2"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-ink">{r.medication_name ?? "Prescription"}</p>
                    <p className="font-mono text-[11px] tabular-nums text-ink-3">
                      {r.patient_name ?? "Patient"} · {formatDay(r.updated_at)}
                    </p>
                    {r.decision_note && (
                      <p className="mt-1 break-words text-xs text-ink-2">{r.decision_note}</p>
                    )}
                  </div>
                  <StatusBadge status={r.status as RefillStatus} />
                </li>
              ))}
            </ul>
          </details>
        )}
      </section>
    </MotionEnter>
  );
}

function RefillQueueItem({
  refill,
  facilityId,
  canReview,
  onReviewAction,
  onReviewed,
}: {
  refill: PrescriptionRefillItem;
  facilityId: string;
  canReview: boolean;
  onReviewAction: RefillRequestsPanelProps["onReviewAction"];
  onReviewed: (message: string) => void;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [declining, setDeclining] = useState(false);
  const [declineNote, setDeclineNote] = useState("");
  const [error, setError] = useState<string | null>(null);

  function submit(decision: "approved" | "declined", note: string) {
    setError(null);
    const fd = new FormData();
    fd.set("facilityId", facilityId);
    fd.set("refillRequestId", refill.id);
    fd.set("decision", decision);
    if (note) fd.set("decisionNote", note);

    startTransition(async () => {
      const result = await onReviewAction(null, fd).catch(() => ({
        ok: false, error: "Unable to confirm the decision. Refresh the queue before trying again.",
        message: undefined,
      }));
      if (!result.ok) {
        setError(result.error ?? "Unable to record this decision. Reload and try again.");
        return;
      }
      setDeclining(false);
      setDeclineNote("");
      onReviewed(
        result.message ??
          (decision === "approved" ? "Refill approved (+1 refill allowed)." : "Refill request declined."),
      );
      router.refresh();
    });
  }

  function handleDeclineSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = declineNote.trim();
    if (trimmed.length < MIN_DECLINE_NOTE) {
      setError(`Give a clinical reason of at least ${MIN_DECLINE_NOTE} characters before declining.`);
      return;
    }
    if (trimmed.length > DECISION_NOTE_MAX) {
      setError(`Keep the reason to ${DECISION_NOTE_MAX} characters or fewer.`);
      return;
    }
    submit("declined", trimmed);
  }

  return (
    <article
      aria-labelledby={`refill-${refill.id}-title`}
      className="rounded-[var(--radius-md)] border border-line bg-sunken p-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 id={`refill-${refill.id}-title`} className="text-sm font-semibold text-ink">
            {refill.medication_name ?? "Prescription"}
          </h3>
          <p className="mt-0.5 text-xs text-ink-3">
            {refill.patient_name ?? "Patient"}
            {refill.dose_summary ? ` · ${refill.dose_summary}` : ""}
          </p>
        </div>
        <StatusBadge status={refill.status} />
      </div>

      <dl className="mt-3 grid grid-cols-2 gap-3 text-xs">
        <div>
          <dt className="text-ink-3">Refills allowed</dt>
          <dd className="mt-0.5 font-mono tabular-nums text-ink">{refill.refills_allowed ?? "Not recorded"}</dd>
        </div>
        <div>
          <dt className="text-ink-3">Requested</dt>
          <dd className="mt-0.5 font-mono tabular-nums text-ink-2">{formatDay(refill.created_at)}</dd>
        </div>
      </dl>

      {refill.patient_note && (
        <p className="mt-3 break-words rounded-[var(--radius-sm)] border border-line bg-raised px-3 py-2 text-xs text-ink-2">
          Patient note: {refill.patient_note}
        </p>
      )}

      {error && (
        <p
          role="alert"
          className="mt-3 rounded-[var(--radius-sm)] border border-danger/45 bg-danger-surface px-3 py-2 text-xs font-medium text-danger"
        >
          {error}
        </p>
      )}

      {canReview && (
        <div className="mt-4 space-y-3 border-t border-line pt-3">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={isPending}
              onClick={() => submit("approved", "")}
              className={BUTTON_APPROVE}
            >
              <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
              Approve refill (+1)
            </button>
            <button
              type="button"
              disabled={isPending}
              aria-expanded={declining}
              onClick={() => {
                setError(null);
                setDeclining((v) => !v);
              }}
              className={BUTTON_DECLINE}
            >
              <Ban className="h-3.5 w-3.5" aria-hidden="true" />
              Decline
            </button>
          </div>

          {declining && (
            <form onSubmit={handleDeclineSubmit} noValidate className="space-y-2">
              <label htmlFor={`decline-note-${refill.id}`} className="mb-1 block text-xs font-semibold text-ink-2">
                Clinical reason for declining (at least {MIN_DECLINE_NOTE} characters)
              </label>
              <textarea
                id={`decline-note-${refill.id}`}
                name="decisionNote"
                rows={2}
                value={declineNote}
                onChange={(e) => setDeclineNote(e.target.value)}
                className={INPUT_CLASS}
              />
              <div className="flex justify-end">
                <button type="submit" disabled={isPending} className={BUTTON_DECLINE}>
                  {isPending ? "Saving…" : "Confirm decline"}
                </button>
              </div>
            </form>
          )}
        </div>
      )}
    </article>
  );
}

