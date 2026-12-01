import Link from "next/link";
import { ArrowUpRight, Landmark, ShieldCheck } from "lucide-react";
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
import { StatGrid, type StatItem } from "@/components/ui/stat-card";
import { StatusBadge } from "@/components/ui/status-badge";

export const instant = false;

type Ledger = {
  rate: number;
  totals: { entries: number; base: number; fees: number };
  entries: LedgerEntryRow[];
};

const RECONCILIATION_META: Record<
  ReconciliationStatus,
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
};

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

export default async function RailsPage() {
  const supabase = await createServerSupabase();
  const facility = await selectedFacility(supabase);

  const { data, error } = facility
    ? await supabase.rpc("api_get_rails_ledger", {
        p_organization_id: facility.id,
      })
    : { data: null, error: null };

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
  const statementDate = new Date().toISOString().slice(0, 10);

  const payoutSharePct =
    totalGross > 0
      ? Math.max(0, Math.min(100, (netClinicPayout / totalGross) * 100))
      : 0;
  const feeSharePct =
    totalGross > 0
      ? Math.max(0, Math.min(100 - payoutSharePct, (totalFees / totalGross) * 100))
      : 0;

  const stats: StatItem[] = [
    {
      label: "Take rate",
      value: `${ratePct}%`,
      detail: "configured platform rate",
    },
    {
      label: "Volume",
      value: ledger ? formatMoney(totalGross, "PKR") : "—",
      detail: "recorded payment base",
    },
    {
      label: "Take",
      value: ledger ? formatMoney(totalFees, "PKR") : "—",
      detail: "accrued rails fee",
      tone: "accent",
    },
    {
      label: "Entries",
      value: ledger ? String(totals?.entries ?? 0) : "—",
      detail: "immutable ledger rows",
    },
  ];

  return (
    <div>
      <section
        aria-label="Printable settlement statement header"
        className="hidden print:block mb-6 border-b border-line-strong pb-4"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-ink-3">
              Wumi Health · Platform Rails Statement
            </p>
            <h2 className="mt-1 text-lg font-semibold text-ink">
              {facilityName}
            </h2>
          </div>
          <div className="text-right font-mono text-xs text-ink-2">
            <p>Statement Date: {statementDate}</p>
            <p>Take Rate: {ratePct}%</p>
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
      </section>

      <PageHeader
        kicker="Platform Rails"
        title="Rails ledger"
        subtitle={`${facilityName} · the take accrues with the payment that caused it, and entries are never edited or deleted.`}
        actions={
          <>
            <RailsSettlementControls
              facilityName={facilityName}
              rate={rate}
              batches={batches}
              entries={entries}
            />
            <Link
              href="/billing"
              className="print:hidden inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-line-strong bg-raised px-3.5 py-2 text-xs font-semibold text-ink-2 transition-colors hover:bg-hover hover:text-ink"
            >
              <span>Open billing</span>
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </>
        }
      />

      {error && <Banner tone="danger">{refusal(error.message)}</Banner>}

      <StatGrid items={stats} />

      <section
        aria-labelledby="rails-settlement-summary-heading"
        className="mb-8 rounded-[var(--radius-md)] border border-line bg-raised p-5 shadow-[var(--lift-sm)] print:break-inside-avoid"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2
              id="rails-settlement-summary-heading"
              className="text-sm font-semibold text-ink"
            >
              Settlement summary &amp; reconciliation
            </h2>
            <p className="mt-0.5 text-xs text-ink-3">
              Gross collections split between net clinic payout and the {ratePct}% Wumi Rails fee.
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-line bg-sunken px-2.5 py-1 font-mono text-[11px] font-medium text-ink-2">
            <ShieldCheck className="h-3.5 w-3.5 text-tide" aria-hidden="true" />
            <span>
              {batches.length > 0
                ? `${batches.length} settlement batch${batches.length === 1 ? "" : "es"}`
                : "Awaiting first recorded payment"}
            </span>
          </span>
        </div>

        <dl className="mt-4 grid gap-4 sm:grid-cols-3">
          <div className="rounded-[var(--radius-sm)] border border-line bg-sunken/60 px-4 py-3">
            <dt className="text-xs font-medium text-ink-3">Gross collections</dt>
            <dd className="mt-1 font-mono text-lg font-semibold tabular-nums text-ink">
              {ledger ? formatMoney(totalGross, "PKR") : "—"}
            </dd>
          </div>
          <div className="rounded-[var(--radius-sm)] border border-line bg-sunken/60 px-4 py-3">
            <dt className="text-xs font-medium text-ink-3">
              −{ratePct}% Wumi Rails fee
            </dt>
            <dd className="mt-1 font-mono text-lg font-semibold tabular-nums text-accent-ink">
              {ledger ? formatMoney(totalFees, "PKR") : "—"}
            </dd>
          </div>
          <div className="rounded-[var(--radius-sm)] border border-line bg-sunken/60 px-4 py-3">
            <dt className="text-xs font-medium text-ink-3">Net clinic payout</dt>
            <dd className="mt-1 font-mono text-lg font-semibold tabular-nums text-tide">
              {ledger ? formatMoney(netClinicPayout, "PKR") : "—"}
            </dd>
          </div>
        </dl>

        <div className="mt-4">
          <div
            aria-hidden="true"
            className="flex h-2.5 w-full overflow-hidden rounded-full bg-sunken border border-line"
          >
            {totalGross > 0 && (
              <>
                <div
                  className="h-full bg-tide transition-all"
                  style={{ width: `${payoutSharePct}%` }}
                />
                <div
                  className="h-full min-w-[4px] bg-accent transition-all"
                  style={{ width: `${feeSharePct}%` }}
                />
              </>
            )}
          </div>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-ink-3">
            <span className="inline-flex items-center gap-1.5">
              <span
                aria-hidden="true"
                className="h-2 w-2 rounded-full bg-tide"
              />
              <span>
                Clinic payout ({totalGross > 0 ? `${payoutSharePct.toFixed(1)}%` : `${(100 - rate * 100).toFixed(1)}%`})
              </span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                aria-hidden="true"
                className="h-2 w-2 rounded-full bg-accent"
              />
              <span>
                Wumi Rails fee ({totalGross > 0 ? `${feeSharePct.toFixed(1)}%` : `${ratePct}%`})
              </span>
            </span>
          </div>
        </div>
      </section>

      {batches.length > 0 && (
        <SectionCard
          title="Settlement batches"
          titleId="rails-batches-heading"
          description="Daily settlement rollups grouped by accrual date and reconciled against the configured take rate."
          noPadding
          className="mb-8"
        >
          <div className="overflow-x-auto">
            <div className="min-w-[680px]">
              <div
                aria-hidden="true"
                className="grid grid-cols-12 gap-3 border-b border-line bg-sunken/60 px-4 py-3 text-xs font-medium uppercase tracking-wide text-ink-4"
              >
                <div className="col-span-2">Batch ID</div>
                <div className="col-span-2">Date</div>
                <div className="col-span-1 text-right">Txns</div>
                <div className="col-span-2 text-right">Gross collections</div>
                <div className="col-span-2 text-right">{ratePct}% Rails fee</div>
                <div className="col-span-2 text-right">Net payout</div>
                <div className="col-span-1 text-right">Reconciliation</div>
              </div>
              <ul className="divide-y divide-line text-sm">
                {batches.map((batch) => {
                  const meta = RECONCILIATION_META[batch.reconciliationStatus];
                  return (
                    <li
                      key={batch.batchId}
                      className="grid grid-cols-12 items-center gap-3 px-4 py-3 transition-colors hover:bg-hover/60 print:break-inside-avoid"
                    >
                      <div className="col-span-2 font-mono text-xs font-semibold text-ink">
                        {batch.batchId}
                      </div>
                      <div className="col-span-2 font-mono text-xs text-ink-3">
                        {batch.date}
                      </div>
                      <div className="col-span-1 text-right font-mono text-xs tabular-nums text-ink-2">
                        {batch.entryCount}
                      </div>
                      <div className="col-span-2 text-right font-mono text-xs tabular-nums text-ink-2">
                        {formatMoney(batch.gross, "PKR")}
                      </div>
                      <div className="col-span-2 text-right font-mono text-xs font-medium tabular-nums text-accent-ink">
                        {formatMoney(batch.railsFee, "PKR")}
                      </div>
                      <div className="col-span-2 text-right font-mono text-xs font-semibold tabular-nums text-tide">
                        {formatMoney(batch.netPayout, "PKR")}
                      </div>
                      <div className="col-span-1 flex justify-end">
                        <span
                          className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-[var(--radius-sm)] border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.06em] shadow-[var(--lift-sm)] ${meta.badgeClass}`}
                        >
                          <span
                            aria-hidden="true"
                            className="h-1.5 w-1.5 shrink-0 rounded-full bg-current"
                          />
                          {meta.label}
                        </span>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>
        </SectionCard>
      )}

      <SectionCard
        title="Ledger entries"
        titleId="rails-ledger-heading"
        description="Read-only, append-only ledger of accrued rails fees across facility payments."
        noPadding
      >
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-line bg-sunken/60 text-xs uppercase tracking-wide text-ink-4">
              <tr>
                {["Accrued", "Invoice", "Base", "Take", "Status"].map((h) => (
                  <th key={h} className="px-4 py-3 font-medium">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {entries.map((e) => (
                <tr key={e.id} className="transition-colors hover:bg-hover/60">
                  <td className="px-4 py-3 font-mono text-xs text-ink-3">
                    {e.accrued_at.slice(0, 16).replace("T", " ")}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs font-medium text-ink">
                    {e.invoice_number ?? "—"}
                  </td>
                  <td className="px-4 py-3 font-mono tabular-nums text-ink-2">
                    {formatMoney(e.base_amount, "PKR")}
                  </td>
                  <td className="px-4 py-3 font-mono font-medium tabular-nums text-accent-ink">
                    {formatMoney(e.fee_amount, "PKR")}
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge status={e.status} />
                  </td>
                </tr>
              ))}
              {entries.length === 0 && (
                <tr>
                  <td colSpan={5}>
                    <EmptyState
                      icon={<Landmark className="h-5 w-5" aria-hidden="true" />}
                      title="No take accrued yet"
                      description="Accrual entries appear the moment a payment is recorded."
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

      <p className="hidden print:block mt-6 border-t border-line pt-3 font-mono text-[10px] text-ink-3">
        Generated from the immutable Wumi Rails ledger for {facilityName} on {statementDate}.
      </p>
    </div>
  );
}
