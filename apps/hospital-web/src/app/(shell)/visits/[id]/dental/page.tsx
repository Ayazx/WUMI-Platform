import { randomUUID } from "node:crypto";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { Banner } from "@/components/ui/banner";
import { SubmitButton } from "@/components/ui/submit-button";
import { createServerSupabase } from "@/lib/supabase/server";
import { selectedFacilityDetail } from "@/lib/facility-context";
import { dentalScribeEnabled } from "@/lib/dental-scribe-config";
import { formatMoney } from "@/lib/money.mjs";
import {
  dentalStageButton,
  dentalStageNotice,
  dentalStageWorkspaceEnabled,
  type DentalStage,
} from "@/lib/dental-stage";
import { closeDentalRecall, completeDentalStage, saveDentalStage } from "./actions";
import { isUuid, type DentalChartData } from "./chart-contract";
import { Odontogram } from "./odontogram";

export const instant = false;

const input = "mt-1 w-full rounded-[var(--radius-sm)] border border-line bg-surface px-3 py-2";
const surfaces = ["occlusal", "incisal", "mesial", "distal", "buccal", "labial", "lingual", "palatal", "whole"];

type Service = {
  id: string;
  display: string;
  category: string;
  currency: string;
  unit_price: number;
};

export default async function DentalVisit({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ result?: string; err?: string }>;
}) {
  if (!dentalStageWorkspaceEnabled()) notFound();
  const [{ id }, query] = await Promise.all([params, searchParams]);
  if (!isUuid(id)) notFound();
  const supabase = await createServerSupabase();
  const facility = await selectedFacilityDetail(supabase);
  const visit = facility ? await supabase.rpc("api_get_encounter_visit", { p_encounter_id: id }) : null;
  const patientId: string | undefined = visit?.data?.patient_id;
  if (!facility || !visit || visit.error || !patientId) {
    return <PageHeader title="Dental treatment is unavailable" subtitle="Select the visit’s facility and verify your access to the record." />;
  }

  const canDocument = visit.data.is_author && visit.data.status === "in-progress";
  const [stageResult, catalog, actor, chartResult] = await Promise.all([
    supabase.rpc("api_list_dental_stages", { p_organization_id: facility.id, p_patient_id: patientId }),
    canDocument ? supabase.rpc("api_list_service_catalog", { p_organization_id: facility.id }) : null,
    supabase.auth.getUser(),
    supabase.rpc("api_list_dental_chart", {
      p_organization_id: facility.id,
      p_patient_id: patientId,
      p_include_history: true,
    }),
  ]);
  const chart = chartResult.data?.ok === true && Array.isArray(chartResult.data.findings) &&
    Array.isArray(chartResult.data.periodontal) ? chartResult.data as DentalChartData : null;
  const stages: DentalStage[] = stageResult.data?.stages ?? [];
  const procedures = ((catalog?.data ?? []) as Service[]).filter(
    service => service.category === "procedure" && service.currency === "PKR",
  );

  return (
    <div className="space-y-5">
      <PageHeader title="Dental treatment" subtitle={facility.name} backHref={`/visits/${id}`} backLabel="Back to visit"
        actions={
          <div className="flex flex-wrap gap-2">
            <Link href={`/visits/${id}/dental/plan`} className={dentalStageButton}>Treatment plan</Link>
            <Link href={`/visits/${id}/dental/imaging`} className={dentalStageButton}>Imaging references</Link>
            {canDocument && dentalScribeEnabled(facility.id) && (
              <Link href={`/visits/${id}/dental/scribe`} className={dentalStageButton}>Scribe draft</Link>
            )}
          </div>
        } />
      {chart ? <Odontogram chart={chart} encounterId={id} canDocument={canDocument} timeZone={facility.timezone} />
        : <Banner tone="warn">The tooth chart could not be loaded. Check your facility and patient access.</Banner>}
      {query.result === "fitting-visit" && (
        <Banner tone="warn">Open the consultation from the fitting appointment to sign this stage.</Banner>
      )}
      {query.result === "lab-pending" ? (
        <Banner tone="warn">Accept the received lab work in the treatment plan before signing this stage.</Banner>
      ) : query.result && query.result !== "fitting-visit" && <Banner tone={query.result === "failed" ? "warn" : "success"}>{dentalStageNotice(query.result)}</Banner>}
      {query.err && <Banner tone="warn">Select the visit’s facility before saving.</Banner>}
      {stageResult.error || !stageResult.data?.ok ? (
        <Banner tone="warn">The treatment stages could not be loaded. Verify facility and chart access.</Banner>
      ) : (
        <SectionCard>
          <h2 className="text-lg font-semibold">Treatment stages</h2>
          {stages.length === 0 ? <p className="mt-2 text-sm text-ink-3">No treatment stages recorded.</p> : (
            <ul className="mt-2 divide-y divide-line">
              {stages.map(stage => (
                <li key={stage.id} className="flex flex-wrap items-center justify-between gap-3 py-4">
                  <div>
                    <p className="font-semibold">{stage.service_label} · Tooth {stage.tooth} · {stage.surface}</p>
                    <p className="text-sm text-ink-3">
                      {formatMoney(Number(stage.price), stage.currency)} · {stage.completed_at ? "Signed complete" : stage.decision ?? "Awaiting approval"}
                    </p>
                    {stage.recall_due && <p className="text-sm text-ink-3">Recall {stage.recall_completed_at ? "completed" : `due ${stage.recall_due}`}</p>}
                  </div>
                  {stage.completed_at && stage.recall_due && !stage.recall_completed_at &&
                    stage.recall_owner_id && stage.recall_owner_id === actor.data.user?.id && (
                    <form action={closeDentalRecall.bind(null, id)}>
                      <input type="hidden" name="stage" value={stage.id} />
                      <SubmitButton className={dentalStageButton}>Mark follow-up complete</SubmitButton>
                    </form>
                  )}
                  {canDocument && stage.decision === "approved" && !stage.completed_at && (
                    <form action={completeDentalStage.bind(null, id)}>
                      <input type="hidden" name="stage" value={stage.id} />
                      <SubmitButton className={dentalStageButton}>Sign completion</SubmitButton>
                    </form>
                  )}
                </li>
              ))}
            </ul>
          )}
        </SectionCard>
      )}
      {canDocument && stageResult.data?.ok && (
        <SectionCard>
          <h2 className="mb-3 text-lg font-semibold">Propose a treatment stage</h2>
          {procedures.length === 0 ? (
            <p className="text-sm text-ink-3">An active PKR procedure is needed in the facility service catalog.</p>
          ) : (
            <form action={saveDentalStage.bind(null, id)} className="space-y-4">
              <input type="hidden" name="request" value={randomUUID()} />
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="text-sm">Procedure
                  <select required name="service" className={input}>
                    <option value="">Choose a procedure</option>
                    {procedures.map(service => <option key={service.id} value={service.id}>{service.display} · {formatMoney(Number(service.unit_price), service.currency)}</option>)}
                  </select>
                </label>
                <label className="text-sm">Tooth number (FDI)
                  <input required name="tooth" className={input} inputMode="numeric" pattern="[1-8][1-8]" maxLength={2} />
                </label>
                <label className="text-sm">Surface
                  <select required name="surface" className={input}>
                    <option value="">Choose a surface</option>
                    {surfaces.map(surface => <option key={surface}>{surface}</option>)}
                  </select>
                </label>
                <label className="text-sm">Recall due (optional)
                  <input type="date" name="recall" className={input} />
                </label>
              </div>
              <SubmitButton className={dentalStageButton}>Save for patient review</SubmitButton>
            </form>
          )}
        </SectionCard>
      )}
    </div>
  );
}
