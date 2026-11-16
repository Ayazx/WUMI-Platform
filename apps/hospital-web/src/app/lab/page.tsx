import Link from "next/link";
import { createServerSupabase } from "@/lib/supabase/server";
import { Nav } from "@/components/nav";
import { InboxRefresh } from "@/components/inbox-refresh";
import { refusal } from "@/lib/errors";
import { SubmitButton } from "@/components/ui/submit-button";
import { acceptOrder } from "./actions";

export const instant = false;

type Order = {
  id: string;
  status: string;
  accepted: boolean;
  priority: string;
  code_code: string;
  code_display: string;
  authored_on: string;
  patient_app_id: string;
};

export default async function LabPage({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string; err?: string }>;
}) {
  const sp = await searchParams;
  const supabase = await createServerSupabase();
  const [{ data, error }, { data: pollSeconds }] = await Promise.all([
    supabase.rpc("api_get_lab_inbox", {}),
    supabase.rpc("inbox_poll_interval_seconds"),
  ]);

  const orders = (data ?? []) as Order[];
  const waiting = orders.filter((o) => !o.accepted).length;

  return (
    <main className="min-h-screen bg-surface p-8 text-ink">
      <Nav />
      <InboxRefresh intervalSeconds={Number(pollSeconds ?? 30)} />
      <h1 className="mb-1 text-2xl font-semibold">Lab inbox</h1>
      <p className="mb-6 text-sm text-ink-3">
        {waiting} waiting to be claimed · {orders.length} in the inbox
      </p>

      {(sp.ok || sp.err || error) && (
        <p
          role="status"
          className="mb-6 rounded-lg border border-line bg-raised px-3 py-2 text-sm text-ink-2"
        >
          {sp.err ? refusal(sp.err) : error ? refusal(error.message) : (sp.ok === "released" ? "Report released." : "Order claimed.")}
        </p>
      )}

      <div className="overflow-x-auto rounded-xl border border-line">
        <table className="w-full text-left text-sm">
          <thead className="bg-raised text-xs uppercase tracking-wide text-ink-4">
            <tr>
              {["Patient", "Test", "Priority", "Status", ""].map((h) => (
                <th key={h} className="px-3 py-2 font-medium">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {orders.map((o) => (
              <tr key={o.id} className="border-t border-line">
                <td className="px-3 py-2 font-mono text-xs text-ink-2">{o.patient_app_id}</td>
                <td className="px-3 py-2 text-ink-2">
                  {o.code_display}
                  <span className="ml-2 text-xs text-ink-4">{o.code_code}</span>
                </td>
                <td className="px-3 py-2 text-xs uppercase tracking-wide text-warn">
                  {o.priority}
                </td>
                <td className="px-3 py-2 text-xs uppercase tracking-wide text-ink-3">
                  {o.accepted ? "claimed" : o.status}
                </td>
                <td className="px-3 py-2">
                  {o.accepted && (
                    <Link
                      href={`/lab/${o.id}`}
                      className="rounded-lg border border-line bg-raised px-3 py-1.5 text-xs font-semibold"
                    >
                      Enter results
                    </Link>
                  )}
                  {!o.accepted && (
                    <form action={acceptOrder}>
                      <input type="hidden" name="orderId" value={o.id} />
                      <SubmitButton className="rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold">
                        Accept
                      </SubmitButton>
                    </form>
                  )}
                </td>
              </tr>
            ))}
            {orders.length === 0 && (
              <tr className="border-t border-line">
                <td colSpan={5} className="px-3 py-6 text-sm text-ink-4">
                  No orders routed to this lab.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </main>
  );
}
