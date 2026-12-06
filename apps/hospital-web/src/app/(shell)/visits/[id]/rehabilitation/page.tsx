import { randomUUID } from "node:crypto";
import { notFound } from "next/navigation";
import { Banner } from "@/components/ui/banner";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { SubmitButton } from "@/components/ui/submit-button";
import { selectedFacilityDetail } from "@/lib/facility-context";
import { createServerSupabase } from "@/lib/supabase/server";
import { createRehabilitationPlan, updateRehabilitationPlan } from "./actions";

export const instant = false;

const uuid = /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i;
const field = "rounded-[var(--radius-sm)] border border-line bg-surface px-3 py-2 text-sm text-ink";
const label = "grid min-w-0 gap-1.5 text-sm font-medium text-ink-2";
const button = "rounded-[var(--radius-sm)] bg-accent px-3 py-2 text-sm font-semibold text-accent-fg";
const chapter = { baseline: "Functional baseline", progress: "Progress", discharge: "Discharge" };
const dispositions = { goals_met: "Goals met", handover: "Handover to another team", discontinued: "Discontinued", other: "Other" };
const messages: Record<string, string> = {
  not_authorized: "This visit or facility does not grant you access to rehabilitation documentation.",
  rehabilitation_visit_not_editable: "Open an in-progress encounter with current chart access before documenting.",
  invalid_argument: "Check the required fields and review date.",
  stale_rehabilitation_plan: "The plan changed. Review its recent entries before saving again.",
  rehabilitation_plan_closed: "The plan has already been closed.",
  request_conflict: "This submission previously saved different information. Review the plan before trying again.",
  facility_frozen: "This facility is paused. Contact your administrator before saving.",
};

type JournalEntry = {
  sequence: number;
  kind: keyof typeof chapter;
  recorded_at: string;
  content: {
    baseline?: string;
    note?: string;
    current?: string;
    disposition?: keyof typeof dispositions;
  };
};
type Plan = {
  id: string;
  version: number;
  title: string;
  status: string;
  target_metric: string;
  target_value: string;
  current_value: string | null;
  next_review_date: string;
  care_instructions: string;
  journal: JournalEntry[];
};

export default async function RehabilitationVisit({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ saved?: string; err?: string }>;
}) {
  const [{ id }, search] = await Promise.all([params, searchParams]);
  if (!uuid.test(id)) notFound();
  const supabase = await createServerSupabase();
  const facility = await selectedFacilityDetail(supabase);
  const result = facility && await supabase.rpc("api_get_rehabilitation_workspace", {
    p_facility_id: facility.id,
    p_encounter_id: id,
  });
  const plans: Plan[] = Array.isArray(result?.data?.plans) ? result.data.plans : [];
  const editable = result?.data?.editable === true;
  const now = new Date();
  const reviewDate = new Intl.DateTimeFormat("en-CA", { timeZone: facility?.timezone ?? "UTC" }).format(now);
  const date = new Intl.DateTimeFormat("en-PK", {
    timeZone: facility?.timezone ?? "UTC", dateStyle: "medium", timeStyle: "short",
  });

  return (
    <div className="space-y-5">
      <PageHeader title="Rehabilitation care plan" subtitle={facility?.name}
        backHref={`/visits/${id}`} backLabel="Back to visit" />
      {search.saved === "yes" && <Banner>Rehabilitation plan updated.</Banner>}
      {search.err && <Banner tone="warn">{Object.hasOwn(messages, search.err)
        ? messages[search.err] : "The update could not be saved. Review the plan and try again."}</Banner>}
      {result?.data?.ok !== true ? (
        <Banner tone="warn">Open the visit in its active facility. Rehabilitation access must be granted by the facility.</Banner>
      ) : (
        <>
          {editable && <SectionCard title="Start a rehabilitation plan">
            <form action={createRehabilitationPlan.bind(null, id)} className="grid gap-3 sm:grid-cols-2">
              <input type="hidden" name="request" value={randomUUID()} />
              <label className={label}>Plan title<input className={field} name="title" maxLength={120} required /></label>
              <label className={label}>Next review date<input className={field} name="review" type="date" min={reviewDate} required /></label>
              <label className={`${label} sm:col-span-2`}>Functional baseline
                <textarea className={field} name="baseline" rows={3} maxLength={2000} required />
              </label>
              <label className={label}>Goal measure<input className={field} name="metric" maxLength={120} required /></label>
              <label className={label}>Goal target<input className={field} name="target" maxLength={120} required /></label>
              <label className={`${label} sm:col-span-2`}>Patient instructions
                <textarea className={field} name="instructions" rows={3} minLength={10} maxLength={1000} required />
              </label>
              <div><SubmitButton className={button}>Save rehabilitation plan</SubmitButton></div>
            </form>
          </SectionCard>}
          {plans.length === 0 && <p className="text-sm text-ink-2">No rehabilitation plans at this facility.</p>}
          {plans.map(plan => (
            <SectionCard key={plan.id} title={plan.title} description={plan.status === "completed"
              ? "Discharged" : `Next review ${plan.next_review_date}`}>
              <dl className="mb-4 grid gap-2 text-sm sm:grid-cols-2">
                <div><dt className="text-ink-3">Goal</dt><dd>{plan.target_metric} · {plan.target_value}</dd></div>
                <div><dt className="text-ink-3">Latest result</dt><dd>{plan.current_value ?? "No progress result recorded"}</dd></div>
                <div className="sm:col-span-2"><dt className="text-ink-3">Patient instructions</dt><dd>{plan.care_instructions}</dd></div>
              </dl>
              <ol className="space-y-3 border-t border-line py-3 text-sm">
                {plan.journal.map(entry => <li key={entry.sequence}>
                  <p className="font-medium">{chapter[entry.kind]} · {date.format(new Date(entry.recorded_at))}</p>
                  <p className="whitespace-pre-wrap text-ink-2">{entry.content.baseline ?? entry.content.note}</p>
                  {entry.content.current && <p>Result: {entry.content.current}</p>}
                  {entry.content.disposition && <p>Disposition: {dispositions[entry.content.disposition]}</p>}
                </li>)}
              </ol>
              {editable && plan.status === "active" && (
                <div className="grid gap-4 border-t border-line pt-4 lg:grid-cols-2">
                  <PlanUpdateForm encounter={id} plan={plan} type="progress" reviewDate={reviewDate} />
                  <PlanUpdateForm encounter={id} plan={plan} type="discharge" reviewDate={reviewDate} />
                </div>
              )}
            </SectionCard>
          ))}
        </>
      )}
    </div>
  );
}

function PlanUpdateForm({ encounter, plan, type, reviewDate }: {
  encounter: string; plan: Plan; type: "progress" | "discharge"; reviewDate: string;
}) {
  return <details className="rounded-[var(--radius-sm)] border border-line p-3 text-sm">
    <summary className="cursor-pointer font-semibold">{type === "progress" ? "Record progress" : "Document discharge"}</summary>
    <form action={updateRehabilitationPlan.bind(null, encounter)} className="mt-3 grid gap-3">
      <input type="hidden" name="request" value={randomUUID()} />
      <input type="hidden" name="plan" value={plan.id} />
      <input type="hidden" name="version" value={plan.version} />
      <input type="hidden" name="kind" value={type} />
      <label className={label}>{type === "progress" ? "Progress note" : "Discharge summary"}
        <textarea className={field} name="note" rows={3} maxLength={2000} required />
      </label>
      <label className={label}>{type === "progress" ? "Current result" : "Final result"}
        <input className={field} name="current" maxLength={120} required />
      </label>
      {type === "progress" ? (
        <label className={label}>Next review date<input className={field} name="review" type="date" min={reviewDate} required /></label>
      ) : <>
        <label className={label}>Disposition<select name="disposition" className={field} required defaultValue="">
          <option value="" disabled>Choose a disposition</option>
          {Object.entries(dispositions).map(([value, text]) => <option key={value} value={value}>{text}</option>)}
        </select></label>
        <label className={label}>Patient discharge instructions
          <textarea className={field} name="instructions" rows={3} minLength={10} maxLength={1000} required />
        </label>
      </>}
      <div><SubmitButton className={button}>{type === "progress" ? "Save progress" : "Close rehabilitation plan"}</SubmitButton></div>
    </form>
  </details>;
}
