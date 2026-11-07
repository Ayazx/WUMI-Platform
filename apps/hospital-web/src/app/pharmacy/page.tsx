import { createServerSupabase } from "@/lib/supabase/server";
import { Nav } from "@/components/nav";
import { acceptPrescription, dispensePrescription } from "./actions";

export const instant = false;

type Row = {
  id: string;
  status: string;
  accepted: boolean;
  priority: string;
  authored_on: string;
  patient_app_id: string;
  pharmacy_display_category: string | null;
};

export default async function PharmacyPage({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string; err?: string }>;
}) {
  const sp = await searchParams;
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.rpc("api_get_pharmacy_inbox", {});

  const rows = (data ?? []) as Row[];
  const waiting = rows.filter((r) => !r.accepted).length;

  return (
    <main className="min-h-screen bg-slate-950 p-8 text-slate-100">
      <Nav />
      <h1 className="mb-1 text-2xl font-semibold">Pharmacy inbox</h1>
      <p className="mb-6 text-sm text-slate-400">
        {waiting} waiting to be claimed · {rows.length} in the inbox
      </p>

      {(sp.ok || sp.err || error) && (
        <p className="mb-6 rounded-lg border border-slate-800 bg-slate-900 px-3 py-2 text-sm text-slate-300">
          {sp.err ?? error?.message ?? "Done."}
        </p>
      )}

      <div className="overflow-x-auto rounded-xl border border-slate-800">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-900 text-xs uppercase tracking-wide text-slate-500">
            <tr>
              {["Patient", "Category", "Priority", "Status", ""].map((h) => (
                <th key={h} className="px-3 py-2 font-medium">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-t border-slate-800">
                <td className="px-3 py-2 font-mono text-xs text-slate-300">{r.patient_app_id}</td>
                <td className="px-3 py-2 text-slate-200">
                  {r.pharmacy_display_category ?? "—"}
                </td>
                <td className="px-3 py-2 text-xs uppercase tracking-wide text-amber-400">
                  {r.priority}
                </td>
                <td className="px-3 py-2 text-xs uppercase tracking-wide text-slate-400">
                  {r.accepted ? "claimed" : r.status}
                </td>
                <td className="px-3 py-2">
                  <div className="flex gap-2">
                    {!r.accepted && (
                      <form action={acceptPrescription}>
                        <input type="hidden" name="requestId" value={r.id} />
                        <button className="rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-semibold">
                          Accept
                        </button>
                      </form>
                    )}
                    {r.accepted && r.status === "active" && (
                      <form action={dispensePrescription} className="flex gap-1">
                        <input type="hidden" name="requestId" value={r.id} />
                        <input
                          name="stepupPassword"
                          type="password"
                          required
                          placeholder="password"
                          className="w-28 rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-xs"
                        />
                        <input
                          name="overrideNote"
                          placeholder="override reason (if blocked)"
                          className="w-40 rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-xs"
                        />
                        <button className="rounded-lg border border-teal-800 px-3 py-1.5 text-xs font-semibold text-teal-300 hover:bg-teal-950">
                          Dispense
                        </button>
                      </form>
                    )}
                  </div>
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr className="border-t border-slate-800">
                <td colSpan={5} className="px-3 py-6 text-sm text-slate-500">
                  No prescriptions routed to this pharmacy.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </main>
  );
}
