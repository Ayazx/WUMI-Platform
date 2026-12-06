"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CircleCheck, CirclePause, CirclePlay, Save, TriangleAlert } from "lucide-react";
import { MotionEnter } from "@/components/motion/motion-enter";
import {
  CARE_PLAN_CATEGORY_LABELS,
  type CarePlanActionResult,
  type CarePlanCategory,
} from "@/components/care-plan-modal";

export type CarePlanStatus = "active" | "on_hold" | "completed" | "cancelled";

/** Shape returned by api_list_patient_care_plans / api_list_my_care_plans (migration 0217). */
export type CarePlanRecord = {
  id: string;
  patient_id: string;
  facility_id: string;
  facility_name: string | null;
  authored_by_name: string | null;
  title: string;
  condition_code: string | null;
  category: CarePlanCategory | "rehabilitation";
  status: CarePlanStatus;
  target_metric: string;
  target_value: string;
  current_value: string | null;
  review_interval_days: number;
  next_review_date: string;
  care_instructions: string;
  is_overdue: boolean;
  created_at: string;
  updated_at: string;
};

const STATUS_LABELS: Record<CarePlanStatus, string> = {
  active: "Active",
  on_hold: "On hold",
  completed: "Completed",
  cancelled: "Cancelled",
};

const STATUS_TONE: Record<CarePlanStatus, string> = {
  active: "bg-accent-surface text-accent-ink border-accent-ink/35",
  on_hold: "bg-warn-surface text-warn border-warn/35",
  completed: "bg-success-surface text-success border-success/35",
  cancelled: "bg-raised text-ink-3 border-line-strong",
};

const BUTTON_BASE =
  "inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border px-3 py-1.5 text-xs font-semibold transition-colors duration-150 disabled:opacity-60";
const BUTTON_NEUTRAL = `${BUTTON_BASE} border-line-strong bg-sunken text-ink-2 hover:bg-hover hover:text-ink`;

const INPUT_CLASS =
  "w-full rounded-[var(--radius-sm)] border border-line-strong bg-sunken px-3 py-2 text-sm text-ink placeholder:text-ink-4 outline-none transition-colors duration-150 focus:border-accent-ink tabular-nums";

type CarePlansPanelProps = {
  plans: CarePlanRecord[];
  updateCarePlanAction: (formData: FormData) => Promise<CarePlanActionResult>;
};

export function CarePlansPanel({ plans, updateCarePlanAction }: CarePlansPanelProps) {
  const openPlans = plans.filter((p) => p.status === "active" || p.status === "on_hold");
  const closedPlans = plans.filter((p) => p.status === "completed" || p.status === "cancelled");

  return (
    <MotionEnter>
      <section
        aria-labelledby="care-plans-panel-title"
        className="rounded-[var(--radius-lg)] border border-line bg-raised p-5 shadow-[var(--lift-sm)]"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="care-plans-panel-title" className="text-sm font-semibold text-ink">
            Chronic care plans
          </h2>
          <p className="font-mono text-[11px] tabular-nums text-ink-3">
            {openPlans.length} open · {closedPlans.length} closed
          </p>
        </div>

        {plans.length === 0 ? (
          <p className="mt-4 text-sm text-ink-3">
            No chronic care plans yet. Create one to track a measurable goal for this patient.
          </p>
        ) : (
          <div className="mt-4 space-y-6">
            {openPlans.length > 0 && (
              <PlanGroup
                heading="Open goals"
                plans={openPlans}
                updateCarePlanAction={updateCarePlanAction}
              />
            )}
            {closedPlans.length > 0 && (
              <PlanGroup
                heading="Closed plans"
                plans={closedPlans}
                updateCarePlanAction={updateCarePlanAction}
              />
            )}
          </div>
        )}
      </section>
    </MotionEnter>
  );
}

function PlanGroup({
  heading,
  plans,
  updateCarePlanAction,
}: {
  heading: string;
  plans: CarePlanRecord[];
  updateCarePlanAction: CarePlansPanelProps["updateCarePlanAction"];
}) {
  return (
    <div>
      <h3 className="text-xs font-semibold uppercase tracking-[0.06em] text-ink-3">{heading}</h3>
      <ul className="mt-3 space-y-3">
        {plans.map((plan) => (
          <li key={plan.id}>
            <CarePlanItem plan={plan} updateCarePlanAction={updateCarePlanAction} />
          </li>
        ))}
      </ul>
    </div>
  );
}

function CarePlanItem({
  plan,
  updateCarePlanAction,
}: {
  plan: CarePlanRecord;
  updateCarePlanAction: CarePlansPanelProps["updateCarePlanAction"];
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [progressDraft, setProgressDraft] = useState("");
  const isOpen = plan.status === "active" || plan.status === "on_hold";

  function submit(entries: Record<string, string>, onDone?: () => void) {
    setErrorMessage(null);
    const fd = new FormData();
    fd.set("planId", plan.id);
    fd.set("patientId", plan.patient_id);
    fd.set("facilityId", plan.facility_id);
    for (const [key, value] of Object.entries(entries)) {
      fd.set(key, value);
    }
    startTransition(async () => {
      const result = await updateCarePlanAction(fd);
      if (!result.ok) {
        setErrorMessage(result.error ?? "Unable to update this care plan. Try again.");
        return;
      }
      onDone?.();
      router.refresh();
    });
  }

  function handleProgressSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = progressDraft.trim();
    if (!value) {
      setErrorMessage("Enter the new current value before saving.");
      return;
    }
    submit({ currentValue: value }, () => setProgressDraft(""));
  }

  return (
    <article
      aria-labelledby={`care-plan-${plan.id}-title`}
      className="rounded-[var(--radius-md)] border border-line bg-sunken p-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h4 id={`care-plan-${plan.id}-title`} className="text-sm font-semibold text-ink">
            {plan.title}
          </h4>
          <p className="mt-0.5 text-xs text-ink-3">
            {plan.category === "rehabilitation" ? "Rehabilitation" : CARE_PLAN_CATEGORY_LABELS[plan.category]}
            {plan.condition_code ? ` · ${plan.condition_code}` : ""}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <span
            className={`inline-flex items-center rounded-[var(--radius-sm)] border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.06em] ${STATUS_TONE[plan.status]}`}
          >
            {STATUS_LABELS[plan.status]}
          </span>
          {plan.is_overdue && (
            <span className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] border border-danger/45 bg-danger-surface px-2 py-0.5 text-[10px] font-semibold text-danger">
              <TriangleAlert className="h-3 w-3" aria-hidden="true" />
              Review overdue
            </span>
          )}
        </div>
      </div>

      <dl className="mt-3 grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
        <div>
          <dt className="text-ink-3">Target</dt>
          <dd className="mt-0.5 font-medium tabular-nums text-ink">
            {plan.target_metric}: {plan.target_value}
          </dd>
        </div>
        <div>
          <dt className="text-ink-3">Current</dt>
          <dd className="mt-0.5 font-medium tabular-nums text-ink">
            {plan.current_value ?? "Not logged"}
          </dd>
        </div>
        <div>
          <dt className="text-ink-3">{plan.category === "rehabilitation" && plan.status === "completed" ? "Disposition" : "Next review"}</dt>
          <dd className="mt-0.5 font-mono tabular-nums text-ink">
            {plan.category === "rehabilitation" && plan.status === "completed" ? "Discharged" : plan.next_review_date}
          </dd>
        </div>
        <div>
          <dt className="text-ink-3">Set by</dt>
          <dd className="mt-0.5 text-ink-2">
            {plan.authored_by_name ?? "Care team"}
            {plan.facility_name ? ` · ${plan.facility_name}` : ""}
          </dd>
        </div>
      </dl>

      <p className="mt-3 text-xs leading-relaxed text-ink-2">{plan.care_instructions}</p>

      {errorMessage && (
        <p
          role="alert"
          className="mt-3 rounded-[var(--radius-sm)] border border-danger/45 bg-danger-surface px-3 py-2 text-xs font-medium text-danger"
        >
          {errorMessage}
        </p>
      )}

      {isOpen && plan.category !== "rehabilitation" && (
        <div className="mt-4 space-y-3 border-t border-line pt-3">
          <details className="group">
            <summary className={`${BUTTON_NEUTRAL} cursor-pointer list-none`}>
              <Save className="h-3.5 w-3.5" aria-hidden="true" />
              Update progress
            </summary>
            <form onSubmit={handleProgressSubmit} className="mt-3 flex flex-wrap items-end gap-2">
              <div className="min-w-[10rem] flex-1">
                <label
                  htmlFor={`care-plan-${plan.id}-progress`}
                  className="mb-1 block text-xs font-semibold text-ink-2"
                >
                  New current value
                </label>
                <input
                  id={`care-plan-${plan.id}-progress`}
                  name="currentValue"
                  type="text"
                  value={progressDraft}
                  onChange={(e) => setProgressDraft(e.target.value)}
                  placeholder={plan.current_value ?? plan.target_value}
                  className={INPUT_CLASS}
                />
              </div>
              <button
                type="submit"
                disabled={isPending}
                className={`${BUTTON_BASE} border-accent-ink/40 bg-accent-surface text-accent-ink hover:bg-hover`}
              >
                Save progress
              </button>
            </form>
          </details>

          <div className="flex flex-wrap gap-2">
            {plan.status === "active" && (
              <button
                type="button"
                disabled={isPending}
                onClick={() => submit({ status: "on_hold" })}
                className={BUTTON_NEUTRAL}
              >
                <CirclePause className="h-3.5 w-3.5" aria-hidden="true" />
                Put on hold
              </button>
            )}
            {plan.status === "on_hold" && (
              <button
                type="button"
                disabled={isPending}
                onClick={() => submit({ status: "active" })}
                className={BUTTON_NEUTRAL}
              >
                <CirclePlay className="h-3.5 w-3.5" aria-hidden="true" />
                Resume
              </button>
            )}
            <button
              type="button"
              disabled={isPending}
              onClick={() => submit({ status: "completed" })}
              className={`${BUTTON_BASE} border-success/40 bg-success-surface text-success hover:bg-hover`}
            >
              <CircleCheck className="h-3.5 w-3.5" aria-hidden="true" />
              Complete
            </button>
          </div>
        </div>
      )}
    </article>
  );
}

