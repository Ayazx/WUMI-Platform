import { randomUUID } from "node:crypto";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { Banner } from "@/components/ui/banner";
import { SubmitButton } from "@/components/ui/submit-button";
import { createServerSupabase } from "@/lib/supabase/server";
import { selectedFacility } from "@/lib/facility-context";
import { formatMoney } from "@/lib/money.mjs";
import { dentalStageButton, dentalStageWorkspaceEnabled, type DentalStage } from "@/lib/dental-stage";
import { createDentalPlan, linkDentalPlanStage } from "./actions";

type Plan = { id: string; title: string };
type Stage = DentalStage & {
  plan_id: string | null;
  appointment_id: string | null;
  appointment_status: string | null;
  appointment_start: string | null;
};
type Booking = { id: string; start_time: string };
const field = "rounded-[var(--radius-sm)] border border-line bg-surface px-3 py-2 text-sm text-ink";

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
      {(saved === "no" || err) && <Banner tone="warn">The plan could not be saved. Check treatment access and the selected appointment.</Banner>}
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
                      <p className="text-sm text-ink-3">{stage.completed_at ? "Completed" : stage.decision} · {formatMoney(Number(stage.price), stage.currency)}</p>
                      {stage.appointment_start && (
                        <p className="text-sm text-ink-3">{formatDate.format(new Date(stage.appointment_start))} · {stage.appointment_status}</p>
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
