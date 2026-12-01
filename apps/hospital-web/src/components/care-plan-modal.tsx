"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { ClipboardList, Plus, Save, X } from "lucide-react";

export type CarePlanActionResult = {
  ok: boolean;
  error?: string;
};

export const CARE_PLAN_CATEGORIES = [
  "diabetes",
  "hypertension",
  "cardiac",
  "respiratory",
  "renal",
  "maternal",
  "general",
] as const;

export type CarePlanCategory = (typeof CARE_PLAN_CATEGORIES)[number];

export const CARE_PLAN_CATEGORY_LABELS: Record<CarePlanCategory, string> = {
  diabetes: "Diabetes",
  hypertension: "Hypertension",
  cardiac: "Cardiac",
  respiratory: "Respiratory",
  renal: "Renal",
  maternal: "Maternal",
  general: "General",
};

const ICD10_PATTERN = /^[A-TV-Z][0-9][0-9A-Z](\.[0-9A-Z]{1,4})?$/;
const MIN_INSTRUCTION_LENGTH = 10;
const MIN_INTERVAL_DAYS = 7;
const MAX_INTERVAL_DAYS = 365;
const DEFAULT_INTERVAL_DAYS = 30;

type CarePlanModalProps = {
  patientId: string;
  patientName: string;
  facilityId: string;
  createCarePlanAction: (formData: FormData) => Promise<CarePlanActionResult>;
};

const INPUT_CLASS =
  "w-full rounded-[var(--radius-sm)] border border-line-strong bg-sunken px-3 py-2 text-sm text-ink placeholder:text-ink-4 outline-none transition-colors duration-150 focus:border-accent-ink";

const LABEL_CLASS = "mb-1 block text-xs font-semibold text-ink-2";

function isoDateInDays(days: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function CarePlanModal({
  patientId,
  patientName,
  facilityId,
  createCarePlanAction,
}: CarePlanModalProps) {
  const router = useRouter();
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const titleRef = useRef<HTMLInputElement | null>(null);

  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<CarePlanCategory>("general");
  const [conditionCode, setConditionCode] = useState("");
  const [targetMetric, setTargetMetric] = useState("");
  const [targetValue, setTargetValue] = useState("");
  const [currentValue, setCurrentValue] = useState("");
  const [reviewIntervalDays, setReviewIntervalDays] = useState(String(DEFAULT_INTERVAL_DAYS));
  const [nextReviewDate, setNextReviewDate] = useState("");
  const [careInstructions, setCareInstructions] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const resetForm = useCallback(() => {
    setTitle("");
    setCategory("general");
    setConditionCode("");
    setTargetMetric("");
    setTargetValue("");
    setCurrentValue("");
    setReviewIntervalDays(String(DEFAULT_INTERVAL_DAYS));
    setNextReviewDate("");
    setCareInstructions("");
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
      titleRef.current?.focus();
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
    if (!title.trim()) return "Enter a title for this care plan.";
    const code = conditionCode.trim().toUpperCase();
    if (code && !ICD10_PATTERN.test(code)) {
      return "The ICD-10 code looks invalid. Use a form such as E11.9 or I10, or leave it blank.";
    }
    if (!targetMetric.trim()) return "Enter the metric to track, for example HbA1c.";
    if (!targetValue.trim()) return "Enter the target value, for example < 7.0 %.";
    const interval = Number(reviewIntervalDays);
    if (
      !Number.isInteger(interval) ||
      interval < MIN_INTERVAL_DAYS ||
      interval > MAX_INTERVAL_DAYS
    ) {
      return `Review interval must be a whole number of days from ${MIN_INTERVAL_DAYS} to ${MAX_INTERVAL_DAYS}.`;
    }
    if (!nextReviewDate) return "Choose the next review date.";
    if (careInstructions.trim().length < MIN_INSTRUCTION_LENGTH) {
      return `Care instructions need at least ${MIN_INSTRUCTION_LENGTH} characters so the care team has context.`;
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
    fd.set("title", title.trim());
    fd.set("category", category);
    const code = conditionCode.trim().toUpperCase();
    if (code) fd.set("conditionCode", code);
    fd.set("targetMetric", targetMetric.trim());
    fd.set("targetValue", targetValue.trim());
    if (currentValue.trim()) fd.set("currentValue", currentValue.trim());
    fd.set("reviewIntervalDays", reviewIntervalDays);
    fd.set("nextReviewDate", nextReviewDate);
    fd.set("careInstructions", careInstructions.trim());

    startTransition(async () => {
      const result = await createCarePlanAction(fd);
      if (!result.ok) {
        setErrorMessage(
          result.error ?? "Unable to create the care plan. Check your inputs and try again.",
        );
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
          setNextReviewDate(isoDateInDays(DEFAULT_INTERVAL_DAYS));
          setOpen(true);
        }}
        aria-haspopup="dialog"
        aria-expanded={open}
        className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] bg-accent px-3.5 py-2 text-xs font-semibold text-accent-fg shadow-[var(--lift-sm)] transition-colors duration-150 hover:bg-accent-hover"
      >
        <Plus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>New care plan</span>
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
              aria-labelledby="care-plan-modal-title"
              className="wumi-popover-in max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-[var(--radius-lg)] border border-line-strong bg-raised shadow-[var(--lift-md)]"
            >
              <div className="flex items-center justify-between gap-3 border-b border-line bg-band/70 px-5 py-4">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-8 w-8 items-center justify-center rounded-[var(--radius-sm)] border border-accent-ink/30 bg-accent-surface text-accent-ink">
                    <ClipboardList className="h-4 w-4" aria-hidden="true" />
                  </div>
                  <div>
                    <h2 id="care-plan-modal-title" className="text-sm font-semibold text-ink">
                      New care plan
                    </h2>
                    <p className="text-xs text-ink-3">{patientName} · Audited care plan</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={closeModal}
                  aria-label="Close care plan dialog"
                  className="rounded-[var(--radius-sm)] border border-line bg-surface p-1.5 text-ink-2 transition-colors hover:bg-hover hover:text-ink"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              <form onSubmit={handleSubmit} className="space-y-4 p-5" noValidate>
                {errorMessage && (
                  <p
                    role="alert"
                    className="rounded-[var(--radius-sm)] border border-danger/45 bg-danger-surface px-3.5 py-2.5 text-xs font-medium text-danger"
                  >
                    {errorMessage}
                  </p>
                )}

                <div>
                  <label htmlFor="care-plan-title" className={LABEL_CLASS}>
                    Title
                  </label>
                  <input
                    ref={titleRef}
                    id="care-plan-title"
                    name="title"
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. Type 2 Diabetes Glycemic Control"
                    className={INPUT_CLASS}
                  />
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="care-plan-category" className={LABEL_CLASS}>
                      Category
                    </label>
                    <select
                      id="care-plan-category"
                      name="category"
                      value={category}
                      onChange={(e) => setCategory(e.target.value as CarePlanCategory)}
                      className={INPUT_CLASS}
                    >
                      {CARE_PLAN_CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {CARE_PLAN_CATEGORY_LABELS[c]}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="care-plan-condition" className={LABEL_CLASS}>
                      Condition ICD-10 (optional)
                    </label>
                    <input
                      id="care-plan-condition"
                      name="conditionCode"
                      type="text"
                      value={conditionCode}
                      onChange={(e) => setConditionCode(e.target.value)}
                      placeholder="E11.9"
                      autoComplete="off"
                      className={`${INPUT_CLASS} font-mono`}
                    />
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="care-plan-metric" className={LABEL_CLASS}>
                      Target metric
                    </label>
                    <input
                      id="care-plan-metric"
                      name="targetMetric"
                      type="text"
                      value={targetMetric}
                      onChange={(e) => setTargetMetric(e.target.value)}
                      placeholder="HbA1c, Systolic BP…"
                      className={INPUT_CLASS}
                    />
                  </div>

                  <div>
                    <label htmlFor="care-plan-target" className={LABEL_CLASS}>
                      Target value
                    </label>
                    <input
                      id="care-plan-target"
                      name="targetValue"
                      type="text"
                      value={targetValue}
                      onChange={(e) => setTargetValue(e.target.value)}
                      placeholder="< 7.0 %"
                      className={`${INPUT_CLASS} tabular-nums`}
                    />
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="care-plan-current" className={LABEL_CLASS}>
                      Current value (optional)
                    </label>
                    <input
                      id="care-plan-current"
                      name="currentValue"
                      type="text"
                      value={currentValue}
                      onChange={(e) => setCurrentValue(e.target.value)}
                      placeholder="6.7 %"
                      className={`${INPUT_CLASS} tabular-nums`}
                    />
                  </div>

                  <div>
                    <label htmlFor="care-plan-interval" className={LABEL_CLASS}>
                      Review interval (days)
                    </label>
                    <input
                      id="care-plan-interval"
                      name="reviewIntervalDays"
                      type="number"
                      inputMode="numeric"
                      min={MIN_INTERVAL_DAYS}
                      max={MAX_INTERVAL_DAYS}
                      value={reviewIntervalDays}
                      onChange={(e) => setReviewIntervalDays(e.target.value)}
                      className={`${INPUT_CLASS} tabular-nums`}
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="care-plan-next-review" className={LABEL_CLASS}>
                    Next review date
                  </label>
                  <input
                    id="care-plan-next-review"
                    name="nextReviewDate"
                    type="date"
                    value={nextReviewDate}
                    onChange={(e) => setNextReviewDate(e.target.value)}
                    className={`${INPUT_CLASS} font-mono tabular-nums`}
                  />
                </div>

                <div>
                  <div className="mb-1 flex items-center justify-between gap-2">
                    <label htmlFor="care-plan-instructions" className="text-xs font-semibold text-ink-2">
                      Care instructions
                    </label>
                    <span
                      className={`font-mono text-[11px] tabular-nums ${
                        careInstructions.trim().length >= MIN_INSTRUCTION_LENGTH
                          ? "text-success"
                          : "text-ink-3"
                      }`}
                    >
                      {careInstructions.trim().length} / {MIN_INSTRUCTION_LENGTH} min chars
                    </span>
                  </div>
                  <textarea
                    id="care-plan-instructions"
                    name="careInstructions"
                    rows={3}
                    value={careInstructions}
                    onChange={(e) => setCareInstructions(e.target.value)}
                    placeholder="Diet, medication adherence, monitoring frequency, when to escalate…"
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
                    <span>{isPending ? "Saving plan…" : "Create care plan"}</span>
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

