import { randomUUID } from "node:crypto";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { Banner } from "@/components/ui/banner";
import { SubmitButton } from "@/components/ui/submit-button";
import { StatusBadge } from "@/components/ui/status-badge";
import { createServerSupabase } from "@/lib/supabase/server";
import { selectedFacility } from "@/lib/facility-context";
import { formatMoney } from "@/lib/money.mjs";
import { dentalStageButton, dentalStageWorkspaceEnabled, stageStatusLabel, type DentalStage } from "@/lib/dental-stage";
import { acceptStageLabCase, addStageLabCase, createDentalPlan, linkDentalPlanStage } from "./actions";

type Plan = { id: string; title: string };
type LabCase = {
  id: string;
  reference: string;
  status: "due" | "dispatched" | "received" | "remake";
  version: number;
  due_at: string;
  accepted_at: string | null;
};
type Stage = DentalStage & {
  plan_id: string | null;
  appointment_id: string | null;
  appointment_status: string | null;
  appointment_start: string | null;
  lab_cases?: LabCase[];
};
type Booking = { id: string; start_time: string };
const field = "rounded-[var(--radius-sm)] border border-line bg-surface px-3 py-2 text-sm text-ink";
const labStatus = {
  due: "Awaiting dispatch",
  dispatched: "Dispatched",
  received: "Received, acceptance pending",
  remake: "Remake requested",
};
const labErrors: Record<string, string> = {
  dental_case_link_unavailable: "Save the stage with a current dental fitting before adding the lab case.",
  dental_case_not_received: "The lab work needs to be marked received before you can accept it.",
  stale_dental_case: "The lab case changed. Review its current status and try again.",
  stage_completed: "This stage or lab acceptance is already complete.",
  facility_frozen: "Contact your administrator to update a paused facility.",
  invalid_dental_case_due_time: "Enter a valid time in the facility’s time zone.",
  dental_case_due_in_past: "The lab due time has already passed. Choose a time later than now.",
  request_conflict: "This attempt changed after submission. Review the existing case before retrying.",
};

export default async function DentalPlans({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ saved?: string; err?: string }>;
}) {
  if (!dentalStageWorkspaceEnabled()) notFound();
  const [{ id }, { saved, err }] = await Promise.all([params, searchParams]);
  const supabase = await createServerSupabase();
  const facility = await selectedFacility(supabase);
  const result = facility ? await supabase.rpc("api_get_dental_plans", {
    p_organization_id: facility.id,
    p_encounter_id: id,
  }) : null;
  const plans: Plan[] = result?.data?.plans ?? [];
  const stages: Stage[] = result?.data?.stages ?? [];
  const bookings: Booking[] = result?.data?.appointments ?? [];
  const formatDate = new Intl.DateTimeFormat("en-PK", {
    dateStyle: "medium", timeStyle: "short", timeZone: result?.data?.timezone ?? "UTC",
  });
  const editable = result?.data?.editable === true;
  const groups = [...plans.map(plan => ({
    ...plan, grouped: stages.filter(stage => stage.plan_id === plan.id),
  })), { id: "unassigned", title: "Unassigned stages", grouped: stages.filter(stage => !stage.plan_id) }];

  return (
    <div className="space-y-5">
      <PageHeader title="Treatment plan" subtitle="Group priced procedures and assign the visits you have booked." backHref={`/visits/${id}/dental`} backLabel="Back to dental treatment" />
      {saved === "yes" && <Banner>Plan saved.</Banner>}
      {saved === "lab-added" && <Banner>Lab case linked to the treatment stage and fitting.</Banner>}
      {saved === "lab-accepted" && <Banner>Lab work accepted. Sign completion after the treatment is performed.</Banner>}
      {(saved === "no" || err) && <Banner tone="warn">{err && Object.hasOwn(labErrors, err)
        ? labErrors[err] : "The change could not be saved. Check treatment access and the selected appointment."}</Banner>}
      {!result?.data?.ok ? <Banner tone="warn">The plan is unavailable. Verify the selected facility and visit access.</Banner> : (
        <>
          {editable && (
            <SectionCard title="Create a plan">
              <form action={createDentalPlan.bind(null, id)} className="flex flex-wrap items-end gap-3">
                <input type="hidden" name="request" value={randomUUID()} />
                <label className="grid gap-1 text-sm">Plan title<input name="title" className={field} required maxLength={80} /></label>
                <SubmitButton className={dentalStageButton}>Create plan</SubmitButton>
              </form>
            </SectionCard>
          )}
          {groups.map(plan => (
            <SectionCard title={plan.title} key={plan.id}>
              {plan.grouped.length ? (
                <ul className="divide-y divide-line">
                  {plan.grouped.map(stage => (
                    <li key={stage.id} className="space-y-2 py-3">
                      <p className="font-medium">{stage.service_label} · Tooth {stage.tooth}</p>
                      <p className="text-sm text-ink-3">{stageStatusLabel(stage)} · {formatMoney(Number(stage.price), stage.currency)}</p>
                      {stage.estimate_acknowledged_at && (
                        <p className="text-sm text-ink-3">Estimate acknowledged {formatDate.format(new Date(stage.estimate_acknowledged_at))}</p>
                      )}
                      {stage.appointment_start && (
                        <p className="flex flex-wrap items-center gap-2 text-sm text-ink-3">{formatDate.format(new Date(stage.appointment_start))} <StatusBadge status={stage.appointment_status ?? "booked"} /></p>
                      )}
                      {stage.lab_cases?.map(item => (
                        <div key={item.id} className="grid gap-2 rounded-[var(--radius-sm)] border border-line p-3 text-sm sm:flex sm:items-center sm:justify-between">
                          <div>
                            <p className="font-medium">Lab reference {item.reference}</p>
                            <p className="text-ink-3">{item.accepted_at
                              ? `Accepted ${formatDate.format(new Date(item.accepted_at))}`
                              : `${labStatus[item.status]} · Due ${formatDate.format(new Date(item.due_at))}`}</p>
                          </div>
                          {editable && !stage.completed_at && item.status === "received" && !item.accepted_at && (
                            <form action={acceptStageLabCase.bind(null, id)}>
                              <input type="hidden" name="case" value={item.id} />
                              <input type="hidden" name="version" value={item.version} />
                              <SubmitButton className={dentalStageButton}>Accept lab work</SubmitButton>
                            </form>
                          )}
                        </div>
                      ))}
                      {editable && !stage.completed_at && stage.appointment_id
                        && ["booked", "arrived", "checked-in"].includes(stage.appointment_status ?? "")
                        && !stage.lab_cases?.length && (
                        <details className="rounded-[var(--radius-sm)] border border-line p-3 text-sm">
                          <summary className="cursor-pointer font-medium">Add lab case for this fitting</summary>
                          <form className="mt-3 flex flex-wrap items-end gap-2" action={addStageLabCase.bind(null, id)}>
                            <input type="hidden" name="stage" value={stage.id} />
                            <input type="hidden" name="appointment" value={stage.appointment_id} />
                            <input type="hidden" name="request" value={randomUUID()} />
                            <label className="grid gap-1">Laboratory<input name="lab" className={field} required maxLength={100} /></label>
                            <label className="grid gap-1">Lab reference<input name="reference" className={field} required maxLength={48} /></label>
                            <label className="grid gap-1">Due in {result.data.timezone}
                              <input type="datetime-local" name="due" className={field} required />
                            </label>
                            <SubmitButton className={dentalStageButton}>Add linked lab case</SubmitButton>
                          </form>
                        </details>
                      )}
                      {editable && !stage.completed_at && plans.length > 0 && (
                        <form className="flex flex-wrap items-end gap-2" action={linkDentalPlanStage.bind(null, id)}>
                          <input type="hidden" name="stage" value={stage.id} />
                          <label className="grid gap-1 text-sm">Plan
                            <select name="plan" className={field} defaultValue={stage.plan_id ?? ""} required>
                              <option value="">Choose a plan</option>
                              {plans.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}
                            </select>
                          </label>
                          <label className="grid gap-1 text-sm">Booked appointment
                            <select name="appointment" className={field} defaultValue={bookings.some(b => b.id === stage.appointment_id) ? stage.appointment_id! : ""}>
                              <option value="">Unscheduled</option>
                              {bookings.map(item => <option key={item.id} value={item.id}>{formatDate.format(new Date(item.start_time))}</option>)}
                            </select>
                          </label>
                          <SubmitButton className={dentalStageButton}>Update stage plan</SubmitButton>
                        </form>
                      )}
                    </li>
                  ))}
                </ul>
              ) : <p className="text-sm text-ink-3">No stages assigned.</p>}
              {plan.id !== "unassigned" && plan.grouped.length > 0 && (
                <p className="mt-3 border-t border-line pt-3 text-sm font-medium">
                  Total estimate {formatMoney(plan.grouped.filter(s => s.decision !== "declined" && s.decision !== "withdrawn").reduce((sum, stage) => sum + Number(stage.price), 0))}
                </p>
              )}
            </SectionCard>
          ))}
        </>
      )}
    </div>
  );
}
