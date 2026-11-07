import { createServerSupabase } from "@/lib/supabase/server";
import { Nav } from "@/components/nav";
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
  const { data, error } = await supabase.rpc("api_get_lab_inbox", {});

  const orders = (data ?? []) as Order[];
  const waiting = orders.filter((o) => !o.accepted).length;

  return (
    <main className="min-h-screen bg-slate-950 p-8 text-slate-100">
      <Nav />
      <h1 className="mb-1 text-2xl font-semibold">Lab inbox</h1>
      <p className="mb-6 text-sm text-slate-400">
        {waiting} waiting to be claimed · {orders.length} in the inbox
      </p>

      {(sp.ok || sp.err || error) && (
        <p className="mb-6 rounded-lg border border-slate-800 bg-slate-900 px-3 py-2 text-sm text-slate-300">
          {sp.err ?? error?.message ?? "Order claimed."}
        </p>
      )}

      <div className="overflow-x-auto rounded-xl border border-slate-800">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-900 text-xs uppercase tracking-wide text-slate-500">
            <tr>
              {["Patient", "Test", "Priority", "Status", ""].map((h) => (
                <th key={h} className="px-3 py-2 font-medium">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {orders.map((o) => (
              <tr key={o.id} className="border-t border-slate-800">
                <td className="px-3 py-2 font-mono text-xs text-slate-300">{o.patient_app_id}</td>
                <td className="px-3 py-2 text-slate-200">
                  {o.code_display}
                  <span className="ml-2 text-xs text-slate-500">{o.code_code}</span>
                </td>
                <td className="px-3 py-2 text-xs uppercase tracking-wide text-amber-400">
                  {o.priority}
                </td>
                <td className="px-3 py-2 text-xs uppercase tracking-wide text-slate-400">
                  {o.accepted ? "claimed" : o.status}
                </td>
                <td className="px-3 py-2">
                  {!o.accepted && (
                    <form action={acceptOrder}>
                      <input type="hidden" name="orderId" value={o.id} />
                      <button className="rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-semibold">
                        Accept
                      </button>
                    </form>
                  )}
                </td>
              </tr>
            ))}
            {orders.length === 0 && (
              <tr className="border-t border-slate-800">
                <td colSpan={5} className="px-3 py-6 text-sm text-slate-500">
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
