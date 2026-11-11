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
  const [{ data, error }, { data: mine }] = await Promise.all([
    supabase.rpc("api_get_pharmacy_inbox", {}),
    // The inbox withholds the drug name until a script is claimed (D6-28/D6-39), and a pharmacist
    // must not dispense blind — so claimed rows get their name from the my-work list, which is
    // exactly the surface that may show it.
    supabase.rpc("api_get_pharmacy_prescriptions", {}),
  ]);

  const names = new Map(
    ((mine ?? []) as { id: string; medication_code_display: string | null }[]).map((m) => [
      m.id,
      m.medication_code_display,
    ]),
  );
  const rows = (data ?? []) as Row[];
  const waiting = rows.filter((r) => !r.accepted).length;

  return (
    <main className="min-h-screen bg-surface p-8 text-ink">
      <Nav />
      <h1 className="mb-1 text-2xl font-semibold">Pharmacy inbox</h1>
      <p className="mb-6 text-sm text-ink-3">
        {waiting} waiting to be claimed · {rows.length} in the inbox
      </p>

      {(sp.ok || sp.err || error) && (
        <p className="mb-6 rounded-lg border border-line bg-raised px-3 py-2 text-sm text-ink-2">
          {sp.err ?? error?.message ?? "Done."}
        </p>
      )}

      <div className="overflow-x-auto rounded-xl border border-line">
        <table className="w-full text-left text-sm">
          <thead className="bg-raised text-xs uppercase tracking-wide text-ink-4">
            <tr>
              {["Patient", "Category", "Priority", "Status", ""].map((h) => (
                <th key={h} className="px-3 py-2 font-medium">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-t border-line">
                <td className="px-3 py-2 font-mono text-xs text-ink-2">{r.patient_app_id}</td>
                <td className="px-3 py-2 text-ink-2">
                  {r.accepted ? (names.get(r.id) ?? r.pharmacy_display_category ?? "—") : "—"}
                  <span className="ml-2 text-xs text-ink-4">
                    {r.pharmacy_display_category ?? ""}
                  </span>
                </td>
                <td className="px-3 py-2 text-xs uppercase tracking-wide text-warn">
                  {r.priority}
                </td>
                <td className="px-3 py-2 text-xs uppercase tracking-wide text-ink-3">
                  {r.accepted ? "claimed" : r.status}
                </td>
                <td className="px-3 py-2">
                  <div className="flex gap-2">
                    {!r.accepted && (
                      <form action={acceptPrescription}>
                        <input type="hidden" name="requestId" value={r.id} />
                        <button className="rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold">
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
                          className="w-28 rounded-lg border border-line-strong bg-surface px-2 py-1.5 text-xs"
                        />
                        <input
                          name="overrideNote"
                          placeholder="override reason (if blocked)"
                          className="w-40 rounded-lg border border-line-strong bg-surface px-2 py-1.5 text-xs"
                        />
                        <button className="rounded-lg border border-accent/40 px-3 py-1.5 text-xs font-semibold text-accent-ink hover:bg-accent-surface">
                          Dispense
                        </button>
                      </form>
                    )}
                  </div>
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr className="border-t border-line">
                <td colSpan={5} className="px-3 py-6 text-sm text-ink-4">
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
