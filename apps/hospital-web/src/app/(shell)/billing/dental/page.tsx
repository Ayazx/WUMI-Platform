import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { Banner } from "@/components/ui/banner";
import { SubmitButton } from "@/components/ui/submit-button";
import { createServerSupabase } from "@/lib/supabase/server";
import { selectedFacility } from "@/lib/facility-context";
import { formatMoney } from "@/lib/money.mjs";
import { dentalStageButton, dentalStageWorkspaceEnabled, type DentalStage } from "@/lib/dental-stage";
import { billDentalStage } from "./actions";

export const instant = false;

export default async function DentalBilling({ searchParams }: { searchParams: Promise<{ failed?: string; err?: string }> }) {
  if (!dentalStageWorkspaceEnabled()) notFound();
  const { failed, err } = await searchParams;
  const supabase = await createServerSupabase();
  const facility = await selectedFacility(supabase);
  const result = facility ? await supabase.rpc("api_list_dental_billable_stages", {
    p_organization_id: facility.id,
  }) : null;
  const stages: DentalStage[] = result?.data?.stages ?? [];

  return (
    <div className="space-y-5">
      <PageHeader title="Dental charges" subtitle="Invoice completed treatment stages at the amount the patient approved." backHref="/billing" backLabel="Back to billing" actions={(
        <>
          <Link className={dentalStageButton} href="/billing/dental/daily">Daily reconciliation</Link>
          <Link className={dentalStageButton} href="/billing/dental/stock">Dental materials</Link>
        </>
      )} />
      {(failed || err) && <Banner tone="warn">Wumi could not prepare the charge. Check the facility, stage and existing invoice before retrying.</Banner>}
      {!result?.data?.ok || result.error ? (
        <Banner tone="warn">Choose a facility where you have billing access to view dental charges.</Banner>
      ) : (
        <SectionCard>
          {stages.length === 0 ? <p>No completed stages for this facility.</p> : (
            <ul className="divide-y divide-line">
              {stages.map(stage => (
                <li key={stage.id} className="flex flex-wrap items-center justify-between gap-3 py-4">
                  <div>
                    <p className="font-semibold">{stage.patient_name ?? `Patient record ending ${stage.patient_id.slice(-8)}`}</p>
                    <p className="text-sm text-ink-3">{stage.service_label} · {formatMoney(Number(stage.price), stage.currency)}</p>
                  </div>
                  {stage.invoice_id ? (
                    <Link className={dentalStageButton} href={`/billing/${stage.invoice_id}`}>Open invoice</Link>
                  ) : (
                    <form action={billDentalStage}>
                      <input type="hidden" name="stage" value={stage.id} />
                      <SubmitButton className={dentalStageButton}>{stage.invoice_voided ? "Reissue voided charge" : "Prepare invoice charge"}</SubmitButton>
                    </form>
                  )}
                </li>
              ))}
            </ul>
          )}
        </SectionCard>
      )}
    </div>
  );
}
