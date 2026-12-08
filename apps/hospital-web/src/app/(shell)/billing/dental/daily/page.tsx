import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { Banner } from "@/components/ui/banner";
import { createServerSupabase } from "@/lib/supabase/server";
import { selectedFacilityDetail } from "@/lib/facility-context";
import { formatMoney } from "@/lib/money.mjs";
import { dentalStageButton, dentalStageWorkspaceEnabled } from "@/lib/dental-stage";
import { paymentMethodLabel } from "@/lib/payment-methods";

type Procedure = {
  dentist: string;
  practitioner_key: string;
  procedure: string;
  treatments: number;
  issued_amount: number;
};

type Collection = {
  method: string;
  payments: number;
  collected_amount: number;
};

export default async function DentalDaily({ searchParams }: { searchParams: Promise<{ date?: string }> }) {
  if (!dentalStageWorkspaceEnabled()) notFound();
  const supabase = await createServerSupabase();
  const facility = await selectedFacilityDetail(supabase);
  const { date } = await searchParams;
  const day = typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date)
    ? date
    : new Intl.DateTimeFormat("sv-SE", { timeZone: facility?.timezone ?? "UTC" }).format(new Date());
  const report = facility && await supabase.rpc("api_dental_daily_billing", {
    p_organization_id: facility.id,
    p_day: day,
  });
  const valid = report?.data?.ok === true && !report.error;
  const procedures: Procedure[] = valid ? report.data.procedures : [];
  const collections: Collection[] = valid ? report.data.collections : [];

  return (
    <div className="space-y-5">
      <PageHeader title="Dental daily reconciliation" subtitle={facility?.name} backHref="/billing/dental" backLabel="Back to dental charges" />
      <form method="get" className="flex flex-wrap items-end gap-3">
        <label className="grid gap-1 text-sm">
          Facility date
          <input className={dentalStageButton} type="date" name="date" defaultValue={day} required />
        </label>
        <button className={dentalStageButton}>View day</button>
      </form>
      {!valid ? <Banner tone="warn">The report could not be loaded. Check the facility, date and billing access.</Banner> : (
        <>
          <SectionCard title="Issued treatment charges" description="Charges grouped by signing clinician and procedure.">
            {procedures.length === 0 ? <p>No treatment charges were issued for this date.</p> : (
              <ul className="divide-y divide-line">
                {procedures.map(row => (
                  <li className="flex flex-wrap justify-between gap-3 py-3" key={JSON.stringify([row.practitioner_key, row.procedure])}>
                    <div><p>{row.procedure}</p><p className="text-sm text-ink-3">{row.dentist} · {row.treatments} {Number(row.treatments) === 1 ? "stage" : "stages"}</p></div>
                    <p className="font-semibold tabular-nums">{formatMoney(Number(row.issued_amount))}</p>
                  </li>
                ))}
              </ul>
            )}
          </SectionCard>
          <SectionCard title="Payments recorded" description="Payments received on invoices with dental charges. Settlement is tracked in Billing.">
            {collections.length === 0 ? <p>No payments were recorded on these invoices for this date.</p> : (
              <ul className="divide-y divide-line">
                {collections.map(row => (
                  <li className="flex flex-wrap justify-between gap-3 py-3" key={row.method}>
                    <div><p>{paymentMethodLabel(row.method)}</p><p className="text-sm text-ink-3">{row.payments} {Number(row.payments) === 1 ? "receipt" : "receipts"}</p></div>
                    <p className="font-semibold tabular-nums">{formatMoney(Number(row.collected_amount))}</p>
                  </li>
                ))}
              </ul>
            )}
          </SectionCard>
        </>
      )}
    </div>
  );
}
