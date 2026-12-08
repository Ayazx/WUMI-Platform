import { dentalStageButton, dentalStageWorkspaceEnabled } from "@/lib/dental-stage";
import styles from "@/components/ui/desk-table.module.css";
import { WumiLogo } from "@/components/brand/wumi-logo";
import Link from "next/link";
import { ArrowUpRight, Filter, Receipt } from "lucide-react";
import { selectedFacility } from "@/lib/facility-context";
import { readDashboardCapabilities } from "@/lib/dashboard-nav";
import { createServerSupabase } from "@/lib/supabase/server";
import { refusal } from "@/lib/errors";
import { formatMoney } from "@/lib/money.mjs";
import {
  BillingExportControls,
  type BillingInvoiceExportRow,
} from "@/components/billing-export-controls";
import { Banner } from "@/components/ui/banner";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { StatGrid, type StatItem } from "@/components/ui/stat-card";
import { StatusBadge } from "@/components/ui/status-badge";

export const instant = false;

const ESTIMATED_RAILS_RATE = 0.025;

type Invoice = {
  id: string;
  number: string;
  status: string;
  patient_id: string;
  patient_label: string | null;
  total: number;
  amount_paid: number;
  currency: string;
  created_at: string;
};

const STATUS_FILTERS: readonly { value: string | null; label: string }[] = [
  { value: null, label: "All" },
  { value: "draft", label: "Draft" },
  { value: "issued", label: "Issued" },
  { value: "partially_paid", label: "Partially paid" },
  { value: "paid", label: "Paid" },
  { value: "void", label: "Void" },
];

export default async function BillingPage({
  searchParams,
}: {
  searchParams: Promise<{ err?: string; status?: string }>;
}) {
  const sp = await searchParams;
  const supabase = await createServerSupabase();

  const facility = await selectedFacility(supabase);
  const facilityName = facility?.name ?? "No facility";
  const dental = dentalStageWorkspaceEnabled() && facility
    ? (await readDashboardCapabilities(supabase, facility.organization_id))?.dental === true : false;
  const activeStatus =
    STATUS_FILTERS.find((f) => f.value !== null && f.value === sp.status)?.value ?? null;

  const { data, error } = facility
    ? await supabase.rpc("api_list_invoices", {
        p_organization_id: facility.id,
        p_status: activeStatus,
      })
    : { data: [] as Invoice[], error: null };

  const invoices = (data ?? []) as Invoice[];
  const nonVoid = invoices.filter((i) => i.status !== "void");
  const totalBilled = nonVoid.reduce((sum, i) => sum + Number(i.total), 0);
  const collected = nonVoid.reduce((sum, i) => sum + Number(i.amount_paid), 0);
  const outstanding = nonVoid.reduce(
    (sum, i) => sum + Number(i.total) - Number(i.amount_paid),
    0,
  );

  const collectionRatePct =
    totalBilled > 0
      ? Math.max(0, Math.min(100, (collected / totalBilled) * 100))
      : 0;
  const estimatedRailsFee = Math.round(collected * ESTIMATED_RAILS_RATE * 100) / 100;
  const estimatedNetPayout = Math.round((collected - estimatedRailsFee) * 100) / 100;
  const statementDate = new Date().toISOString().slice(0, 10);

  const exportRows: BillingInvoiceExportRow[] = invoices.map((i) => ({
    number: i.number,
    status: i.status,
    created_at: i.created_at,
    total: Number(i.total),
    amount_paid: Number(i.amount_paid),
    currency: i.currency,
  }));

  const activeFilterLabel =
    STATUS_FILTERS.find((f) => f.value === activeStatus)?.label ?? "All";

  const stats: StatItem[] = [
    {
      label: "Total billed",
      value: formatMoney(totalBilled, "PKR"),
      detail: "excluding voided invoices",
    },
    {
      label: "Collected",
      value: formatMoney(collected, "PKR"),
      detail: "recorded payments",
      tone: "accent",
    },
    {
      label: "Outstanding",
      value: formatMoney(outstanding, "PKR"),
      detail: "balance remaining",
      tone: outstanding > 0 ? "warn" : "default",
    },
    {
      label: "Invoices",
      value: invoices.length,
      detail: activeStatus ? `filtered: ${activeFilterLabel}` : "all statuses",
    },
  ];

  return (
    <div>
      {facility && !error && <section
        aria-label="Printable billing statement header"
        className="hidden print:block mb-6 border-b border-line-strong pb-4"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <WumiLogo variant="full" size="sm" monochrome />
            <p className="mt-2 font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-ink-3">
              Wumi Health · Billing Statement
            </p>
            <h2 className="mt-1 text-lg font-semibold text-ink">{facilityName}</h2>
          </div>
          <div className="text-right font-mono text-xs text-ink-2">
            <p>Statement Date: {statementDate}</p>
            <p>Status Filter: {activeFilterLabel}</p>
          </div>
        </div>
        <dl className="mt-4 grid grid-cols-4 gap-4 border-t border-line pt-3 text-xs">
          <div>
            <dt className="text-ink-3">Total Billed</dt>
            <dd className="mt-0.5 font-mono font-semibold tabular-nums text-ink">
              {formatMoney(totalBilled, "PKR")}
            </dd>
          </div>
          <div>
            <dt className="text-ink-3">Collected</dt>
            <dd className="mt-0.5 font-mono font-semibold tabular-nums text-ink">
              {formatMoney(collected, "PKR")}
            </dd>
          </div>
          <div>
            <dt className="text-ink-3">Est. 2.5% Rails Fee</dt>
            <dd className="mt-0.5 font-mono font-semibold tabular-nums text-ink">
              {formatMoney(estimatedRailsFee, "PKR")}
            </dd>
          </div>
          <div>
            <dt className="text-ink-3">Est. Net Payout</dt>
            <dd className="mt-0.5 font-mono font-semibold tabular-nums text-ink">
              {formatMoney(estimatedNetPayout, "PKR")}
            </dd>
          </div>
        </dl>
      </section>}

      <PageHeader
        kicker="Billing"
        title="Invoices"
        subtitle={`${facilityName} · Create an invoice from an appointment in the waiting room.`}
        actions={
          <>
            {facility && !error && <BillingExportControls invoices={exportRows} />}
            {dental && <Link className={dentalStageButton} href="/billing/dental">Dental charges</Link>}
            {facility && (
              <Link
                href="/billing/prices"
                className="print:hidden inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-line-strong bg-raised px-3.5 py-2 text-xs font-semibold text-ink-2 transition-colors hover:bg-hover hover:text-ink"
              >
                <span>Price list</span>
              </Link>
            )}
            <Link
              href="/queue"
              className="print:hidden inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-line-strong bg-raised px-3.5 py-2 text-xs font-semibold text-ink-2 transition-colors hover:bg-hover hover:text-ink"
            >
              <span>Waiting room</span>
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
            <Link
              href="/rails?view=batches"
              className="print:hidden inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-line-strong bg-raised px-3.5 py-2 text-xs font-semibold text-ink-2 transition-colors hover:bg-hover hover:text-ink"
            >
              <span>Settlement batches</span>
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </>
        }
      />

      {sp.err && <Banner tone="warn">{refusal(sp.err)}</Banner>}
      {error && <Banner tone="danger">{refusal(error.message)}</Banner>}

      <nav
        aria-label="Filter invoices by status"
        className="print:hidden mb-5 flex flex-wrap items-center gap-2"
      >
        <span className="inline-flex items-center gap-1.5 pe-1 text-xs font-medium text-ink-4">
          <Filter className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Status</span>
        </span>
        {STATUS_FILTERS.map((filter) => {
          const isActive = activeStatus === filter.value;
          const href = filter.value ? `/billing?status=${filter.value}` : "/billing";
          return (
            <Link
              key={filter.label}
              href={href}
              aria-current={isActive ? "page" : undefined}
              className={
                isActive
                  ? "inline-flex items-center rounded-full bg-accent px-3 py-1 text-xs font-semibold transition-colors hover:bg-accent-hover"
                  : "inline-flex items-center rounded-full border border-line bg-raised px-3 py-1 text-xs font-medium text-ink-3 transition-colors hover:border-line-strong hover:bg-hover hover:text-ink"
              }
            >
              {filter.label}
            </Link>
          );
        })}
      </nav>

      {facility && !error && (
        <section aria-label="Invoice totals" className="print:hidden">
          <h2 className="mb-2 text-sm font-semibold text-ink">Totals for {activeFilterLabel.toLowerCase()} invoices</h2>
          <StatGrid items={stats} />
        </section>
      )}

      <SectionCard
        title="Invoice list"
        titleId="invoices-heading"
        description={error || !facility ? undefined :
          activeStatus
            ? `Showing ${invoices.length} ${activeFilterLabel.toLowerCase()} invoice${invoices.length === 1 ? "" : "s"}.`
            : `Showing ${invoices.length} invoice${invoices.length === 1 ? "" : "s"} for this facility.`
        }
        noPadding
      >
        {error || !facility ? (
          <p className="p-4 text-sm text-ink-2">{error ? "The invoice list is unavailable. Refresh to try again." : "Choose a facility to view its invoices."}</p>
        ) : <div role="region" aria-label="Invoice list" tabIndex={0} className="overflow-x-auto">
          <table aria-label="Invoices" role="table" className={`${styles.table} w-full text-left text-sm`}>
            <thead role="rowgroup" className="border-b border-line bg-sunken/60 text-xs uppercase tracking-wide text-ink-4">
              <tr role="row">
                {["Invoice", "Patient", "Status", "Total", "Paid", "Outstanding", "Action"].map((h) => (
                  <th scope="col" role="columnheader"
                    key={h}
                    className={`px-4 py-3 font-medium ${h === "Action" ? "print:hidden" : ""}`}
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody role="rowgroup" className="divide-y divide-line">
              {invoices.map((i) => (
                <tr role="row" key={i.id} className="transition-colors hover:bg-hover/60">
                  <td role="cell" data-label="Invoice" className="px-4 py-3 font-mono text-xs font-medium text-ink">{i.number}</td>
                  <td role="cell" data-label="Patient" className="px-4 py-3 text-ink-2">{i.patient_label ?? "—"}</td>
                  <td role="cell" data-label="Status" className="px-4 py-3">
                    <StatusBadge status={i.status} />
                  </td>
                  <td role="cell" data-label="Total" className="px-4 py-3 font-mono tabular-nums text-ink">
                    {formatMoney(i.total, i.currency)}
                  </td>
                  <td role="cell" data-label="Paid" className="px-4 py-3 font-mono tabular-nums text-ink-3">
                    {formatMoney(i.amount_paid, i.currency)}
                  </td>
                  <td role="cell" data-label="Outstanding" className="px-4 py-3 font-mono font-medium tabular-nums text-ink">
                    {formatMoney(Number(i.total) - Number(i.amount_paid), i.currency)}
                  </td>
                  <td role="cell" data-wide="true" data-label="Action" className="print:hidden px-4 py-3 text-right">
                    <Link
                      href={`/billing/${i.id}`}
                      className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] border border-line px-2.5 py-1 text-xs font-medium text-accent-ink transition-colors hover:border-line-strong hover:bg-raised"
                    >
                      Open invoice
                      <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                    </Link>
                  </td>
                </tr>
              ))}
              {invoices.length === 0 && (
                <tr role="row">
                  <td role="cell" colSpan={7}>
                    <EmptyState
                      icon={<Receipt className="h-5 w-5" aria-hidden="true" />}
                      title="No invoices yet."
                      description={
                        activeStatus
                          ? `No ${activeFilterLabel.toLowerCase()} invoices found for this facility.`
                          : "Open a visit from the front desk queue to create the first invoice."
                      }
                      actionHref={activeStatus ? "/billing" : "/queue"}
                      actionLabel={activeStatus ? "Show all invoices" : "Open front desk queue"}
                    />
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>}
      </SectionCard>
      {facility && !error && (
        <details className="mt-5 rounded-[var(--radius-md)] border border-line bg-raised p-4 text-sm print:hidden">
          <summary id="billing-rails-breakdown-heading" className="cursor-pointer font-medium">Collection and payout estimate</summary>
          <p className="mt-2 text-ink-2">For the selected invoices, {collectionRatePct.toFixed(1)}% of the billed amount has been collected. At an estimated 2.5% fee, the fee is {formatMoney(estimatedRailsFee, "PKR")} and the estimated payout is {formatMoney(estimatedNetPayout, "PKR")}. See Settlement batches for recorded fees and payouts.</p>
        </details>
      )}
    </div>
  );
}
