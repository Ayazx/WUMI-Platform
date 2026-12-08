import { formatTimestamp } from "@/lib/clinic-time";
import styles from "@/components/ui/desk-table.module.css";
import { WumiLogo } from "@/components/brand/wumi-logo";
import { SettlementList } from "./settlement-list";
import Link from "next/link";
import { ArrowUpRight, Landmark } from "lucide-react";
import { selectedFacility } from "@/lib/facility-context";
import { createServerSupabase } from "@/lib/supabase/server";
import { refusal } from "@/lib/errors";
import { formatMoney } from "@/lib/money.mjs";
import {
  RailsSettlementControls,
  type LedgerEntryRow,
  type ReconciliationStatus,
  type SettlementBatch,
} from "@/components/rails-settlement-controls";
import { Banner } from "@/components/ui/banner";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { StatusBadge } from "@/components/ui/status-badge";

export const instant = false;

type Ledger = {
  rate: number;
  totals: { entries: number; base: number; fees: number };
  entries: LedgerEntryRow[];
};

type PersistedSettlementBatch = {
  id: string;
  period_kind: string;
  period_start: string;
  period_end: string;
  payment_count: number;
  gross_collected: number;
  platform_fee: number;
  rounding_adjustment: number;
  net_payable: number;
  status: string;
};

const RECONCILIATION_META: Record<
  ReconciliationStatus | "exception",
  { label: string; badgeClass: string }
> = {
  settled: {
    label: "Settled",
    badgeClass: "bg-success-surface text-success border-success/35",
  },
  reconciled: {
    label: "Reconciled",
    badgeClass: "bg-accent-surface text-accent-ink border-accent-ink/35",
  },
  pending_review: {
    label: "Pending review",
    badgeClass: "bg-warn-surface text-warn border-warn/35",
  },
  exception: {
    label: "Exception",
    badgeClass: "bg-danger-surface text-danger border-danger/35",
  },
};

function parsePersistedBatches(raw: unknown): PersistedSettlementBatch[] {
  if (!raw || typeof raw !== "object") return [];
  const list = (raw as { batches?: unknown }).batches;
  if (!Array.isArray(list)) return [];
  const out: PersistedSettlementBatch[] = [];
  for (const item of list) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    const id = typeof row.id === "string" ? row.id : "";
    const periodStart = typeof row.period_start === "string" ? row.period_start : "";
    if (!id || !periodStart) continue;
    out.push({
      id,
      period_kind: String(row.period_kind ?? "daily"),
      period_start: periodStart,
      period_end: String(row.period_end ?? periodStart),
      payment_count: Number(row.payment_count ?? 0),
      gross_collected: Number(row.gross_collected ?? 0),
      platform_fee: Number(row.platform_fee ?? 0),
      rounding_adjustment: Number(row.rounding_adjustment ?? 0),
      net_payable: Number(row.net_payable ?? 0),
      status: String(row.status ?? "pending_review"),
    });
  }
  return out;
}

function buildSettlementBatches(
  entries: LedgerEntryRow[],
  rate: number,
): SettlementBatch[] {
  const byDay = new Map<string, LedgerEntryRow[]>();
  for (const entry of entries) {
    const day = entry.accrued_at.slice(0, 10);
    const list = byDay.get(day);
    if (list) list.push(entry);
    else byDay.set(day, [entry]);
  }

  return Array.from(byDay.entries())
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([day, group]) => {
      const gross = group.reduce((sum, e) => sum + Number(e.base_amount), 0);
      const railsFee = group.reduce((sum, e) => sum + Number(e.fee_amount), 0);
      const netPayout = gross - railsFee;

      const allSettled = group.every(
        (e) => e.status === "settled" || e.status === "paid",
      );
      const allReconciled = group.every((e) => {
        const expected = Math.round(Number(e.base_amount) * rate * 100) / 100;
        const statusOk =
          e.status === "accrued" ||
          e.status === "invoiced" ||
          e.status === "settled" ||
          e.status === "paid";
        return statusOk && Math.abs(Number(e.fee_amount) - expected) <= 0.05;
      });

      const reconciliationStatus: ReconciliationStatus = allSettled
        ? "settled"
        : allReconciled
          ? "reconciled"
          : "pending_review";

      return {
        batchId: `STL-${day}`,
        date: day,
        entryCount: group.length,
        gross,
        railsFee,
        netPayout,
        reconciliationStatus,
      };
    });
}

export default async function RailsPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string; ok?: string; err?: string }>;
}) {
  const sp = await searchParams;
  const isBatchesView = sp.view === "batches";

  const supabase = await createServerSupabase();
  const facility = await selectedFacility(supabase);

  const [{ data, error }, { data: persistedBatchesRaw, unavailable: statementsUnavailable }] = facility
    ? await Promise.all([
        supabase.rpc("api_get_rails_ledger", {
          p_organization_id: facility.id,
        }),
        supabase
          .rpc("api_list_settlement_batches", {
            p_organization_id: facility.id,
            p_limit: 30,
          })
          .then(
            (res) => ({ data: res.data, unavailable: Boolean(res.error) }),
            () => ({ data: null, unavailable: true }),
          ),
      ])
    : [{ data: null, error: null }, { data: null, unavailable: false }];

  const ledger = data as Ledger | null;
  const totals = ledger?.totals;
  const entries = ledger?.entries ?? [];
  const rate = ledger?.rate ?? 0.025;
  const ratePct = (rate * 100).toFixed(1);
  const facilityName = facility?.name ?? "No facility";

  const totalGross = Number(totals?.base ?? 0);
  const totalFees = Number(totals?.fees ?? 0);
  const netClinicPayout = totalGross - totalFees;
  const batches = buildSettlementBatches(entries, rate);
  const persistedBatches = parsePersistedBatches(persistedBatchesRaw);
  const statementDate = new Date().toISOString().slice(0, 10);

  return (
    <div>
      {ledger && !error && <section
        aria-label="Printable settlement statement header"
        className="hidden print:block mb-6 border-b border-line-strong pb-4"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <WumiLogo variant="full" size="sm" monochrome />
            <p className="mt-2 font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-ink-3">
              Settlement statement
            </p>
            <h2 className="mt-1 text-lg font-semibold text-ink">
              {facilityName}
            </h2>
          </div>
          <div className="text-right font-mono text-xs text-ink-2">
            <p>Statement Date: {statementDate}</p>
            <p>Platform fee: {ratePct}%</p>
          </div>
        </div>
        <dl className="mt-4 grid grid-cols-3 gap-4 border-t border-line pt-3 text-xs">
          <div>
            <dt className="text-ink-3">Gross Collections</dt>
            <dd className="mt-0.5 font-mono font-semibold tabular-nums text-ink">
              {formatMoney(totalGross, "PKR")}
            </dd>
          </div>
          <div>
            <dt className="text-ink-3">{ratePct}% Wumi Rails Fee</dt>
            <dd className="mt-0.5 font-mono font-semibold tabular-nums text-ink">
              {formatMoney(totalFees, "PKR")}
            </dd>
          </div>
          <div>
            <dt className="text-ink-3">Net Clinic Payout</dt>
            <dd className="mt-0.5 font-mono font-semibold tabular-nums text-ink">
              {formatMoney(netClinicPayout, "PKR")}
            </dd>
          </div>
        </dl>
      </section>}

      <PageHeader
        kicker="Billing"
        title={isBatchesView ? "Settlement batches" : "Payments & settlements"}
        subtitle={facilityName}
        actions={
          <>
            {ledger && !error && <RailsSettlementControls
              facilityName={facilityName}
              rate={rate}
              batches={batches}
              entries={entries}
            />}
            <Link
              href="/billing"
              className="print:hidden inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-line-strong bg-raised px-3.5 py-2 text-xs font-semibold text-ink-2 transition-colors hover:bg-hover hover:text-ink"
            >
              <span>Invoices</span>
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </>
        }
      />

      {error && <Banner tone="danger">{refusal(error.message)}</Banner>}
      {sp.err && <Banner tone="danger">{refusal(sp.err)}</Banner>}
      {sp.ok && <Banner tone="success">Settlement update saved.</Banner>}

      <nav aria-label="Payment views" className="mb-5 flex flex-wrap gap-2 print:hidden">
        {[
          { label: "Settlement batches", href: "/rails?view=batches", selected: isBatchesView },
          { label: "Payment entries", href: "/rails", selected: !isBatchesView },
        ].map((item) => (
          <Link key={item.href} href={item.href} aria-current={item.selected ? "page" : undefined}
            className={item.selected ? "rounded-[var(--radius-sm)] bg-accent px-3 py-2 text-sm font-semibold text-accent-fg" : "rounded-[var(--radius-sm)] border border-line-strong bg-raised px-3 py-2 text-sm text-ink-2"}>
            {item.label}
          </Link>
        ))}
      </nav>

      {ledger && !error ? (
        <section aria-labelledby="rails-settlement-summary-heading" className="mb-5 rounded-[var(--radius-md)] border border-line bg-raised p-4 print:hidden">
          <h2 id="rails-settlement-summary-heading" className="text-sm font-semibold">Settlement summary</h2>
          <dl className="mt-3 grid gap-3 sm:grid-cols-3">
            {[
              ["Collected", totalGross],
              [`Wumi fee (${ratePct}%)`, totalFees],
              ["Net clinic payout", netClinicPayout],
            ].map(([label, amount]) => (
              <div key={label}><dt className="text-xs text-ink-3">{label}</dt>
                <dd className="mt-1 font-mono text-base font-semibold tabular-nums">{formatMoney(Number(amount), "PKR")}</dd>
              </div>
            ))}
          </dl>
        </section>
      ) : <p className="mb-4 text-sm text-ink-2">{facility ? "Payment totals are unavailable. Refresh to try again." : "Choose a facility to see its payments."}</p>}

      {isBatchesView ? (
        <>
          {statementsUnavailable && <Banner tone="warn">Closed period statements could not be loaded. Refresh to try again.</Banner>}
          {persistedBatches.length > 0 && (
            <SectionCard title="Closed period statements" titleId="rails-persisted-batches-heading" description="Finalized statements issued for the period shown." noPadding>
              <SettlementList label="Closed period statements" rows={persistedBatches.map((batch) => {
                const status = batch.status === "settled" || batch.status === "reconciled" || batch.status === "exception"
                  ? batch.status : "pending_review";
                return {
                  id: batch.id, period: batch.period_start === batch.period_end ? batch.period_start : `${batch.period_start} – ${batch.period_end}`,
                  reference: batch.period_kind, count: batch.payment_count, net: batch.net_payable, gross: batch.gross_collected,
                  fee: batch.platform_fee, adjustment: batch.rounding_adjustment, status: RECONCILIATION_META[status],
                };
              })} />
            </SectionCard>
          )}
          {batches.length > 0 && (
            <SectionCard title="Daily settlement totals" titleId="rails-daily-rollups-heading" description="Calculated from recorded payments. Closed statements appear separately." noPadding>
              <SettlementList label="Daily settlement rollups" rows={batches.map((batch) => ({
                id: batch.batchId, period: batch.date, reference: batch.batchId, count: batch.entryCount,
                net: batch.netPayout, gross: batch.gross, fee: batch.railsFee, status: RECONCILIATION_META[batch.reconciliationStatus],
              }))} />
            </SectionCard>
          )}
          <SectionCard
            title="Payments by batch"
            titleId="rails-reconciled-items-heading"
            description="Recorded payments grouped by settlement date."
            noPadding
          >
            <div role="region" aria-label="Payment table" tabIndex={0} className="overflow-x-auto">
              <table aria-label="Payments by batch" role="table" className={`${styles.table} w-full text-left text-sm`}>
                <thead role="rowgroup" className="border-b border-line bg-sunken/60 text-xs uppercase tracking-wide text-ink-3">
                  <tr role="row">
                    {[
                      "Batch",
                      "Date",
                      "Invoice",
                      "Gross",
                      `Rails fee (${ratePct}%)`,
                      "Net payout",
                      "Status",
                    ].map((h) => (
                      <th scope="col" role="columnheader" key={h} className="px-4 py-3 font-medium">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody role="rowgroup" className="divide-y divide-line">
                  {entries.map((e) => {
                    const day = e.accrued_at.slice(0, 10);
                    const base = Number(e.base_amount);
                    const fee = Number(e.fee_amount);
                    const net = base - fee;
                    return (
                      <tr role="row" key={e.id} className="transition-colors hover:bg-hover/60">
                        <td role="cell" data-label="Batch" className="px-4 py-3 font-mono text-xs font-semibold text-ink">
                          STL-{day}
                        </td>
                        <td role="cell" data-label="Date" className="px-4 py-3 font-mono text-xs text-ink-3">
                          {day}
                        </td>
                        <td role="cell" data-label="Invoice" className="px-4 py-3 font-mono text-xs font-medium text-ink">
                          {e.invoice_number ?? "—"}
                        </td>
                        <td role="cell" data-label="Collected" className="px-4 py-3 font-mono tabular-nums text-ink-2">
                          {formatMoney(base, "PKR")}
                        </td>
                        <td role="cell" data-label="Platform fee" className="px-4 py-3 font-mono font-medium tabular-nums text-accent-ink">
                          {formatMoney(fee, "PKR")}
                        </td>
                        <td role="cell" data-label="Net payout" className="px-4 py-3 font-mono font-semibold tabular-nums text-tide">
                          {formatMoney(net, "PKR")}
                        </td>
                        <td role="cell" data-label="Status" className="px-4 py-3">
                          <StatusBadge status={e.status} />
                        </td>
                      </tr>
                    );
                  })}
                  {ledger && !error && entries.length === 0 && (
                    <tr role="row">
                      <td role="cell" colSpan={7}>
                        <EmptyState
                          icon={<Landmark className="h-5 w-5" aria-hidden="true" />}
                          title="No payment entries yet"
                          description="Batches appear when payments are recorded."
                          actionHref="/billing"
                          actionLabel="Open billing"
                        />
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </SectionCard>
        </>
      ) : (
        <SectionCard
          title="Payment entries"
          titleId="rails-ledger-heading"
          description="Payments and platform fees recorded for this facility."
          noPadding
        >
          <div role="region" aria-label="Payment table" tabIndex={0} className="overflow-x-auto">
            <table aria-label="Payment entries" role="table" className={`${styles.table} w-full text-left text-sm`}>
              <thead role="rowgroup" className="border-b border-line bg-sunken/60 text-xs uppercase tracking-wide text-ink-3">
                <tr role="row">
                  {["Accrued", "Invoice", "Collected", "Platform fee", "Status"].map((h) => (
                    <th scope="col" role="columnheader" key={h} className="px-4 py-3 font-medium">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody role="rowgroup" className="divide-y divide-line">
                {entries.map((e) => (
                  <tr role="row" key={e.id} className="transition-colors hover:bg-hover/60">
                    <td role="cell" data-label="Accrued" className="px-4 py-3 font-mono text-xs text-ink-3">
                      {formatTimestamp(e.accrued_at)}
                    </td>
                    <td role="cell" data-label="Invoice" className="px-4 py-3 font-mono text-xs font-medium text-ink">
                      {e.invoice_number ?? "—"}
                    </td>
                    <td role="cell" data-label="Collected" className="px-4 py-3 font-mono tabular-nums text-ink-2">
                      {formatMoney(e.base_amount, "PKR")}
                    </td>
                    <td role="cell" data-label="Platform fee" className="px-4 py-3 font-mono font-medium tabular-nums text-accent-ink">
                      {formatMoney(e.fee_amount, "PKR")}
                    </td>
                    <td role="cell" data-label="Status" className="px-4 py-3">
                      <StatusBadge status={e.status} />
                    </td>
                  </tr>
                ))}
                {ledger && !error && entries.length === 0 && (
                  <tr role="row">
                    <td role="cell" colSpan={5}>
                      <EmptyState
                        icon={<Landmark className="h-5 w-5" aria-hidden="true" />}
                        title="No platform fees recorded yet"
                        description="Entries appear when a payment is recorded."
                        actionHref="/billing"
                        actionLabel="Open billing"
                      />
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </SectionCard>
      )}

      <p className="hidden print:block mt-6 border-t border-line pt-3 font-mono text-[10px] text-ink-3">
        Generated from the immutable Wumi Rails ledger for {facilityName} on {statementDate}.
      </p>
    </div>
  );
}
