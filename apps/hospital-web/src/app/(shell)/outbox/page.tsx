import { revalidatePath } from "next/cache";
import { CloudOff, RefreshCw } from "lucide-react";
import { Banner } from "@/components/ui/banner";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { StatGrid, type StatItem } from "@/components/ui/stat-card";
import { StatusBadge } from "@/components/ui/status-badge";
import { SubmitButton } from "@/components/ui/submit-button";
import { refusal } from "@/lib/errors";
import { createServerSupabase } from "@/lib/supabase/server";

export const instant = false;

type OutboxRow = {
  id: number;
  operation: string;
  status: string;
  attempt_count: number;
  created_at: string;
};

async function refreshQueue() {
  "use server";
  revalidatePath("/outbox");
}

const stamp = (value: string) => (value ? value.slice(0, 16).replace("T", " ") : "—");

/**
 * G-12 staff desk over api_get_outbox_status(). The RPC returns only the caller's
 * rows and no payload, so this screen shows operation and state without ever
 * holding a patient identifier. A row here is a recorded write, not proof it was
 * applied — that verdict belongs to the target RPC.
 */
export default async function OutboxPage() {
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.rpc("api_get_outbox_status");
  const rows = (data ?? []) as OutboxRow[];
  const failed = rows.filter((row) => row.status === "failed").length;
  const pending = rows.filter((row) => row.status !== "failed" && row.status !== "applied").length;

  const kpis: StatItem[] = [
    {
      label: "Queued writes",
      value: rows.length,
      detail: "Recorded for this account",
      tone: "default",
    },
    {
      label: "Pending sync",
      value: pending,
      detail: pending > 0 ? "Awaiting background sync" : "All caught up",
      tone: pending > 0 ? "accent" : "default",
    },
    {
      label: "Failed writes",
      value: failed,
      detail: failed > 0 ? "Requires manual review" : "No failures recorded",
      tone: failed > 0 ? "danger" : "default",
    },
  ];

  return (
    <div className="space-y-8">
      <PageHeader
        kicker="Sync & Resilience"
        title="Offline queue"
        subtitle="Writes this account queued while offline, newest first. The read returns your rows only — no payload and no patient identifier."
        actions={
          <form action={refreshQueue}>
            <SubmitButton className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-line-strong bg-raised px-3.5 py-2 text-sm font-semibold text-ink-2 hover:bg-hover">
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              <span>Refresh status</span>
            </SubmitButton>
          </form>
        }
      />

      <div>
        {error && <Banner tone="warn">{refusal(error.message)}</Banner>}
        {!error && failed > 0 && (
          <Banner tone="warn">
            {failed} queued {failed === 1 ? "write" : "writes"} failed. The row is kept so a person
            can decide what to do; this desk cannot replay it.
          </Banner>
        )}
      </div>

      {!error && <StatGrid items={kpis} />}

      {!error && (
        <SectionCard
          title="Sync outbox status"
          titleId="outbox-queue-heading"
          description="A row here is a recorded offline write, not proof it was applied — that verdict belongs to the target RPC."
          noPadding
        >
          {rows.length === 0 ? (
            <EmptyState
              icon={<CloudOff className="h-5 w-5" aria-hidden="true" />}
              title="Nothing queued for this account"
              description="Offline writes recorded by your workstation appear here until they are synced or reviewed."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <caption className="sr-only">Queued writes for this account</caption>
                <thead>
                  <tr className="border-b border-line bg-band/30 text-xs uppercase tracking-wide text-ink-3">
                    <th scope="col" className="px-5 py-3 font-medium">
                      Queued
                    </th>
                    <th scope="col" className="px-5 py-3 font-medium">
                      Operation
                    </th>
                    <th scope="col" className="px-5 py-3 font-medium">
                      Status
                    </th>
                    <th scope="col" className="px-5 py-3 text-right font-medium">
                      Attempts
                    </th>
                    <th scope="col" className="px-5 py-3 text-right font-medium">
                      Entry
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {rows.map((row) => (
                    <tr
                      key={row.id}
                      className="align-top transition-colors hover:bg-hover/60"
                    >
                      <td className="px-5 py-3.5 font-mono text-xs tabular-nums text-ink-2">
                        {stamp(row.created_at)}
                      </td>
                      <td className="px-5 py-3.5 font-mono text-xs font-medium text-ink">
                        {row.operation}
                      </td>
                      <td className="px-5 py-3.5">
                        <StatusBadge status={row.status} />
                      </td>
                      <td className="px-5 py-3.5 text-right font-mono text-xs tabular-nums text-ink-2">
                        {row.attempt_count}
                      </td>
                      <td className="px-5 py-3.5 text-right font-mono text-xs tabular-nums text-ink-3">
                        #{row.id}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </SectionCard>
      )}
    </div>
  );
}
