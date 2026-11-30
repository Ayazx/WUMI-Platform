import { revalidatePath } from "next/cache";
import { Banner } from "@/components/ui/banner";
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

  return (
    <div>

      <header className="mb-6">
        <h1 className="text-2xl font-semibold">Offline queue</h1>
        <p className="mt-1 max-w-prose text-sm text-ink-3">
          Writes this account queued while offline, newest first. The read returns your rows only —
          no payload and no patient identifier.
        </p>
      </header>

      {error && <Banner tone="warn">{refusal(error.message)}</Banner>}
      {!error && failed > 0 && (
        <Banner tone="warn">
          {failed} queued {failed === 1 ? "write" : "writes"} failed. The row is kept so a person can
          decide what to do; this desk cannot replay it.
        </Banner>
      )}

      <form action={refreshQueue} className="mb-5">
        <SubmitButton className="rounded-[var(--radius-sm)] border border-line-strong px-3 py-1.5 text-sm text-ink-2 hover:bg-raised">
          Refresh status
        </SubmitButton>
      </form>

      {error ? null : rows.length === 0 ? (
        <p className="text-sm text-ink-3">Nothing queued for this account.</p>
      ) : (
        <table className="w-full border-collapse text-sm">
          <caption className="sr-only">Queued writes for this account</caption>
          <thead>
            <tr className="border-b border-line text-left text-xs uppercase tracking-wide text-ink-3">
              <th scope="col" className="py-2 pe-4">Queued</th>
              <th scope="col" className="py-2 pe-4">Operation</th>
              <th scope="col" className="py-2 pe-4">Status</th>
              <th scope="col" className="py-2 pe-4 text-right">Attempts</th>
              <th scope="col" className="py-2 text-right">Entry</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} className="border-b border-line align-top">
                <td className="py-3 pe-4 font-mono text-xs text-ink-2">{stamp(row.created_at)}</td>
                <td className="py-3 pe-4 font-mono text-xs text-ink">{row.operation}</td>
                <td className="py-3 pe-4"><StatusBadge status={row.status} /></td>
                <td className="py-3 pe-4 text-right text-ink-2">{row.attempt_count}</td>
                <td className="py-3 text-right font-mono text-xs text-ink-3">#{row.id}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
