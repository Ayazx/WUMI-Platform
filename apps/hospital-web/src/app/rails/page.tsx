import { createServerSupabase } from "@/lib/supabase/server";
import { Nav } from "@/components/nav";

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

const money = (n: number) =>
  `PKR ${Number(n).toLocaleString("en-PK", { minimumFractionDigits: 2 })}`;

export default async function RailsPage() {
  const supabase = await createServerSupabase();
  const { data: facilities } = await supabase
    .from("facilities")
    .select("id, name")
    .limit(1);
  const facility = facilities?.[0] as { id: string; name: string } | undefined;

  const { data, error } = facility
    ? await supabase.rpc("api_get_rails_ledger", {
        p_organization_id: facility.id,
      })
    : { data: null, error: null };

  const ledger = data as Ledger | null;
  const totals = ledger?.totals;

  const stats: [string, string][] = [
    ["take rate", `${((ledger?.rate ?? 0.025) * 100).toFixed(1)}%`],
    ["volume", money(totals?.base ?? 0)],
    ["take", money(totals?.fees ?? 0)],
    ["entries", String(totals?.entries ?? 0)],
  ];

  return (
    <main className="min-h-screen bg-slate-950 p-8 text-slate-100">
      <Nav />
      <h1 className="mb-1 text-2xl font-semibold">Rails ledger</h1>
      <p className="mb-6 text-sm text-slate-400">
        {facility?.name ?? "No facility"} · the take accrues with the payment that
        caused it, and entries are never edited or deleted.
      </p>

      {error && (
        <p className="mb-6 rounded-lg border border-amber-900 bg-amber-950/40 px-3 py-2 text-sm text-amber-300">
          {error.message}
        </p>
      )}

      <section className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {stats.map(([label, value]) => (
          <div key={label} className="rounded-xl border border-slate-800 bg-slate-900 p-5">
            <p className="text-2xl font-semibold tabular-nums">{value}</p>
            <p className="mt-1 text-xs uppercase tracking-wide text-slate-500">{label}</p>
          </div>
        ))}
      </section>

      <div className="overflow-x-auto rounded-xl border border-slate-800">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-900 text-xs uppercase tracking-wide text-slate-500">
            <tr>
              {["Accrued", "Invoice", "Base", "Take", "Status"].map((h) => (
                <th key={h} className="px-3 py-2 font-medium">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {(ledger?.entries ?? []).map((e) => (
              <tr key={e.id} className="border-t border-slate-800">
                <td className="px-3 py-2 text-slate-400">
                  {e.accrued_at.slice(0, 16).replace("T", " ")}
                </td>
                <td className="px-3 py-2 font-mono text-xs text-slate-300">
                  {e.invoice_number ?? "—"}
                </td>
                <td className="px-3 py-2 tabular-nums text-slate-300">{money(e.base_amount)}</td>
                <td className="px-3 py-2 tabular-nums text-teal-300">{money(e.fee_amount)}</td>
                <td className="px-3 py-2 text-xs uppercase tracking-wide text-slate-500">
                  {e.status}
                </td>
              </tr>
            ))}
            {!ledger?.entries?.length && (
              <tr className="border-t border-slate-800">
                <td colSpan={5} className="px-3 py-6 text-sm text-slate-500">
                  No take accrued yet — it appears the moment a payment is recorded.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </main>
  );
}
