import Link from "next/link";
import { ArrowUpRight, Landmark } from "lucide-react";
import { selectedFacility } from "@/lib/facility-context";
import { createServerSupabase } from "@/lib/supabase/server";
import { refusal } from "@/lib/errors";
import { formatMoney } from "@/lib/money.mjs";
import { Banner } from "@/components/ui/banner";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { StatGrid, type StatItem } from "@/components/ui/stat-card";
import { StatusBadge } from "@/components/ui/status-badge";

export const instant = false;

type Entry = {
  id: string;
  kind: string;
  base_amount: number;
  fee_amount: number;
  status: string;
  invoice_number: string | null;
  accrued_at: string;
};

type Ledger = {
  rate: number;
  totals: { entries: number; base: number; fees: number };
  entries: Entry[];
};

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

  const stats: StatItem[] = [
    {
      label: "Take rate",
      value: `${((ledger?.rate ?? 0.025) * 100).toFixed(1)}%`,
      detail: "configured platform rate",
    },
    {
      label: "Volume",
      value: ledger ? formatMoney(totals?.base ?? 0, "PKR") : "—",
      detail: "recorded payment base",
    },
    {
      label: "Take",
      value: ledger ? formatMoney(totals?.fees ?? 0, "PKR") : "—",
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
      <PageHeader
        kicker="Platform Rails"
        title="Rails ledger"
        subtitle={`${facility?.name ?? "No facility"} · the take accrues with the payment that caused it, and entries are never edited or deleted.`}
        actions={
          <Link
            href="/billing"
            className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-line-strong bg-raised px-3.5 py-2 text-xs font-semibold text-ink-2 transition-colors hover:bg-hover hover:text-ink"
          >
            <span>Open billing</span>
            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        }
      />

      {error && <Banner tone="danger">{refusal(error.message)}</Banner>}

      <StatGrid items={stats} />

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
                      description="No take accrued yet — it appears the moment a payment is recorded."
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
    </div>
  );
}
