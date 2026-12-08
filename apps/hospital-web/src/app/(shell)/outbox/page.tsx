import { formatTimestamp } from "@/lib/clinic-time";
import { revalidatePath } from "next/cache";
import { CloudOff, RefreshCw } from "lucide-react";
import { Banner } from "@/components/ui/banner";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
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

const stamp = (value: string) => formatTimestamp(value);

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
  const groups = [
    { label: "Needs review", rows: rows.filter((row) => row.status === "failed") },
    {
      label: "Waiting to sync",
      rows: rows.filter((row) => row.status !== "failed" && row.status !== "applied"),
    },
    { label: "Completed", rows: rows.filter((row) => row.status === "applied") },
  ];
  const failed = groups[0].rows.length;

  return (
    <div className="space-y-8">
      <PageHeader
        kicker="Offline updates"
        title="Sync status"
        subtitle="Check the progress of updates you queued offline."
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
            {failed} {failed === 1 ? "update needs" : "updates need"} review. Contact your facility
            administrator with the entry number.
          </Banner>
        )}
      </div>

      {!error && (
        <SectionCard
          title="My offline updates"
          titleId="outbox-queue-heading"
          description="Completed updates have been applied. Items needing review remain in the list."
          noPadding
        >
          {rows.length === 0 ? (
            <EmptyState
              icon={<CloudOff className="h-5 w-5" aria-hidden="true" />}
              title="Nothing queued for this account"
              description="Offline writes recorded by your workstation appear here until they are synced or reviewed."
            />
          ) : (
            <div className="space-y-5 p-4">
              {groups
                .filter((group) => group.rows.length > 0)
                .map((group) => (
                  <section key={group.label} aria-label={group.label}>
                    <h3 className="text-sm font-semibold">
                      {group.label} ({group.rows.length})
                    </h3>
                    <ul className="mt-2 divide-y divide-line">
                      {group.rows.map((row) => (
                        <li key={row.id} className="py-3">
                          <p className="break-words text-sm font-medium">
                            {row.operation.replaceAll("_", " ")}
                          </p>
                          <p className="text-xs text-ink-3">
                            Queued {stamp(row.created_at)} · {row.attempt_count} attempts
                          </p>
                          <details className="mt-1 text-xs text-ink-3">
                            <summary className="cursor-pointer">Entry details</summary>
                            <p>
                              Entry #{row.id} · {row.status.replaceAll("_", " ")}
                            </p>
                          </details>
                        </li>
                      ))}
                    </ul>
                  </section>
                ))}
            </div>
          )}
        </SectionCard>
      )}
    </div>
  );
}
