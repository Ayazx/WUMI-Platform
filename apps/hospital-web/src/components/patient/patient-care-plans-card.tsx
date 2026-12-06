import { Activity, CalendarClock } from "lucide-react";
import { MotionEnter } from "@/components/motion/motion-enter";
import type { CarePlanRecord } from "@/components/care-plans-panel";

const CATEGORY_LABELS: Record<CarePlanRecord["category"], string> = {
  diabetes: "Diabetes",
  hypertension: "Hypertension",
  cardiac: "Cardiac",
  respiratory: "Respiratory",
  renal: "Renal",
  maternal: "Maternal",
  general: "General",
  rehabilitation: "Rehabilitation",
};

/** Whole days from `toIso` to `fromIso` (both YYYY-MM-DD). Positive = `fromIso` is later. */
function daysBetween(fromIso: string, toIso: string): number {
  const from = Date.parse(`${fromIso}T00:00:00Z`);
  const to = Date.parse(`${toIso}T00:00:00Z`);
  return Math.round((from - to) / 86_400_000);
}

function reviewLabel(nextReviewDate: string, todayIso: string): string {
  const days = daysBetween(nextReviewDate, todayIso);
  if (days === 0) return "Review due today";
  if (days > 0) return `Review in ${days} ${days === 1 ? "day" : "days"}`;
  const late = -days;
  return `Review overdue by ${late} ${late === 1 ? "day" : "days"}`;
}

type PatientCarePlansCardProps = {
  plans: CarePlanRecord[];
  /** Injected by the page so the countdown is computed against one consistent date. */
  todayIso?: string;
};

/** Read-only care goals for the patient portal (/patient and /patient/records). */
export function PatientCarePlansCard({
  plans,
  todayIso = new Date().toISOString().slice(0, 10),
}: PatientCarePlansCardProps) {
  const activePlans = plans.filter((p) => p.status === "active" || p.status === "on_hold");
  const dischargedPlans = plans.filter((p) => p.category === "rehabilitation" && p.status === "completed");

  return (
    <MotionEnter>
      <section
        aria-labelledby="patient-care-plans-title"
        className="rounded-[var(--radius-lg)] border border-line bg-raised p-5 shadow-[var(--lift-sm)]"
      >
        <div className="flex items-center gap-2">
          <Activity className="h-4 w-4 text-accent-ink" aria-hidden="true" />
          <h2 id="patient-care-plans-title" className="text-sm font-semibold text-ink">
            Care plans and goals
          </h2>
        </div>

        {activePlans.length === 0 ? (
          <p className="mt-4 text-sm text-ink-3">
            You have no active care goals right now. Your care team will add them here when needed.
          </p>
        ) : (
          <ul className="mt-4 space-y-3">
            {activePlans.map((plan) => (
              <li
                key={plan.id}
                className="rounded-[var(--radius-md)] border border-line bg-sunken p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold text-ink">{plan.title}</h3>
                    <p className="mt-0.5 text-xs text-ink-3">
                      {CATEGORY_LABELS[plan.category]}
                      {plan.facility_name ? ` · ${plan.facility_name}` : ""}
                    </p>
                  </div>
                  {plan.status === "on_hold" && (
                    <span className="rounded-[var(--radius-sm)] border border-warn/35 bg-warn-surface px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.06em] text-warn">
                      On hold
                    </span>
                  )}
                </div>

                <p className="mt-3 inline-flex flex-wrap items-center gap-1.5 rounded-[var(--radius-sm)] border border-accent-ink/35 bg-accent-surface px-2.5 py-1 text-xs font-medium tabular-nums text-accent-ink">
                  <span>Now: {plan.current_value ?? "not logged yet"}</span>
                  <span aria-hidden="true">→</span>
                  <span>
                    Goal: {plan.target_metric} {plan.target_value}
                  </span>
                </p>

                <p className="mt-3 flex items-center gap-1.5 text-xs text-ink-2">
                  <CalendarClock className="h-3.5 w-3.5 text-ink-3" aria-hidden="true" />
                  <span
                    className={
                      plan.is_overdue ? "font-semibold text-danger" : "tabular-nums"
                    }
                  >
                    {reviewLabel(plan.next_review_date, todayIso)}
                  </span>
                </p>

                <p className="mt-3 text-xs leading-relaxed text-ink-2">{plan.care_instructions}</p>
              </li>
            ))}
          </ul>
        )}
        {dischargedPlans.length > 0 && (
          <div className="mt-4 space-y-3 border-t border-line pt-3">
            <h3 className="text-sm font-semibold text-ink">Rehabilitation discharge instructions</h3>
            <ul className="space-y-3">
              {dischargedPlans.map(plan => (
                <li key={plan.id} className="rounded-[var(--radius-sm)] border border-line p-3 text-sm">
                  <p className="font-semibold text-ink">{plan.title}</p>
                  <p className="mt-1 whitespace-pre-wrap text-ink-2">{plan.care_instructions}</p>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>
    </MotionEnter>
  );
}

