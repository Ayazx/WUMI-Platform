import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { Banner } from "@/components/ui/banner";
import { SubmitButton } from "@/components/ui/submit-button";
import { createServerSupabase } from "@/lib/supabase/server";
import { formatMoney } from "@/lib/money.mjs";
import {
  dentalStageButton,
  dentalStageNotice,
  dentalStageWorkspaceEnabled,
  stageStatusLabel,
  type DentalStage,
} from "@/lib/dental-stage";
import { acknowledgeDentalEstimate, decideDentalStage } from "./actions";

export const instant = false;

export default async function MyDentalTreatment({
  searchParams,
}: {
  searchParams: Promise<{ result?: string }>;
}) {
  if (!dentalStageWorkspaceEnabled()) notFound();
  const { result } = await searchParams;
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.rpc("api_list_my_dental_stages");
  const stages: DentalStage[] = data?.stages ?? [];

  return (
    <div className="space-y-4">
      <PageHeader title="Dental treatment" subtitle="Review each proposed procedure and record your decision." backHref="/patient/appointments" backLabel="Back to appointments" />
      {result && <Banner tone={result === "failed" ? "warn" : "success"}>{dentalStageNotice(result)}</Banner>}
      {error || !data?.ok ? <Banner tone="warn">Dental treatment could not be loaded. Ask your clinic to confirm your access if this continues.</Banner> : (
        stages.length === 0 ? <SectionCard><p>No dental treatment stages are available to you.</p></SectionCard> :
          stages.map(stage => (
            <SectionCard key={stage.id}>
              <h2 className="text-lg font-semibold">{stage.service_label}</h2>
              {stage.organization_name && <p className="text-sm text-ink-3">{stage.organization_name}</p>}
              {stage.patient_id && <p className="text-sm text-ink-3">
                {stage.patient_name ? `Patient: ${stage.patient_name}` : `Patient record ending ${stage.patient_id.slice(-8)}`}
              </p>}
              <p className="mt-1 text-sm text-ink-3">Tooth {stage.tooth} · <span className="capitalize">{stage.surface}</span> · {formatMoney(Number(stage.price), stage.currency)}</p>
              {stage.recall_due && <p className="text-sm text-ink-3">Follow-up check {stage.recall_completed_at ? "completed" : `due ${stage.recall_due}`}</p>}
              <p className="mt-2 text-sm font-medium">{stageStatusLabel(stage, "patient")}</p>
              {!stage.completed_at && (
                <form action={decideDentalStage} className="mt-3 flex flex-wrap gap-2">
                  <input type="hidden" name="organization" value={stage.organization_id} />
                  <input type="hidden" name="stage" value={stage.id} />
                  <input type="hidden" name="decisionVersion" value={stage.decision_id ?? ""} />
                  {stage.decision === "approved" ? (
                    <SubmitButton className={dentalStageButton} name="decision" value="withdrawn">Withdraw approval</SubmitButton>
                  ) : (
                    <>
                      <SubmitButton className={dentalStageButton} name="decision" value="approved">Approve this stage</SubmitButton>
                      {stage.decision !== "declined" && <SubmitButton className={dentalStageButton} name="decision" value="declined">Decline this stage</SubmitButton>}
                    </>
                  )}
                </form>
              )}
              {(stage.estimate_can_acknowledge || stage.estimate_acknowledged_at) && (
                <div className="mt-3 space-y-2 border-t border-line pt-3 text-sm">
                  <p>Estimate {formatMoney(Number(stage.price), stage.currency)}
                    {stage.estimate_acknowledged_at && " · Acknowledged"}
                  </p>
                  {!stage.completed_at && stage.estimate_can_acknowledge && !stage.estimate_acknowledged_at && (
                    <form action={acknowledgeDentalEstimate} className="space-y-2">
                      <input type="hidden" name="organization" value={stage.organization_id} />
                      <input type="hidden" name="stage" value={stage.id} />
                      <input type="hidden" name="amount" value={String(stage.price)} />
                      <input type="hidden" name="currency" value={stage.currency} />
                      <p className="text-ink-3">Confirm you saw this amount. You can record your treatment decision separately.</p>
                      <SubmitButton className={dentalStageButton}>Acknowledge estimate</SubmitButton>
                    </form>
                  )}
                </div>
              )}
            </SectionCard>
          ))
      )}
    </div>
  );
}
