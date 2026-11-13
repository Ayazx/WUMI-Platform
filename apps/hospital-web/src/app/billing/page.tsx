import Link from "next/link";
import { createServerSupabase } from "@/lib/supabase/server";
import { Nav } from "@/components/nav";
import { refusal } from "@/lib/errors";

export const instant = false;

type Invoice = {
  id: string;
  number: string;
  status: string;
  patient_id: string;
  patient_label: string | null;
  total: number;
  amount_paid: number;
  currency: string;
  created_at: string;
};

const money = (amount: number, currency: string) =>
  `${currency} ${Number(amount).toLocaleString("en-PK", { minimumFractionDigits: 0 })}`;

const tone: Record<string, string> = {
  draft: "bg-raised text-ink-2",
  issued: "bg-accent-surface text-accent-ink",
  partially_paid: "bg-warn-surface text-warn",
  paid: "bg-success-surface text-success",
  void: "bg-raised text-ink-4 line-through",
};

export default async function BillingPage({
  searchParams,
}: {
  searchParams: Promise<{ err?: string; status?: string }>;
}) {
  const sp = await searchParams;
  const supabase = await createServerSupabase();

  const { data: facilities } = await supabase.from("facilities").select("id, name").limit(1);
  const facility = facilities?.[0] as { id: string; name: string } | undefined;

  const { data, error } = facility
    ? await supabase.rpc("api_list_invoices", {
        p_organization_id: facility.id,
        p_status: sp.status ?? null,
      })
    : { data: [] as Invoice[], error: null };

  const invoices = (data ?? []) as Invoice[];
  const outstanding = invoices
    .filter((i) => i.status !== "void")
    .reduce((sum, i) => sum + Number(i.total) - Number(i.amount_paid), 0);
  const collected = invoices
    .filter((i) => i.status !== "void")
    .reduce((sum, i) => sum + Number(i.amount_paid), 0);

  return (
    <main className="min-h-screen bg-surface p-8 text-ink">
      <Nav />

      <h1 className="mb-1 text-2xl font-semibold">Billing</h1>
      <p className="mb-6 text-sm text-ink-3">
        {facility?.name ?? "No facility"} · every invoice is a draft until issued, and
        issued invoices never change — corrections are a void and a new invoice.
      </p>

      {sp.err && (
        <p className="mb-6 rounded-lg border border-warn/40 bg-warn-surface/40 px-3 py-2 text-sm text-warn">
          {refusal(sp.err)}
        </p>
      )}
      {error && (
        <p className="mb-6 rounded-lg border border-warn/40 bg-warn-surface/40 px-3 py-2 text-sm text-warn">
          {error.message}
        </p>
      )}

      <section className="mb-8 grid gap-4 sm:grid-cols-3">
        {[
          ["outstanding", money(outstanding, "PKR")],
          ["collected", money(collected, "PKR")],
          ["invoices", String(invoices.length)],
        ].map(([label, value]) => (
          <div key={label} className="rounded-xl border border-line bg-raised p-5">
            <p className="text-2xl font-semibold tabular-nums">{value}</p>
            <p className="mt-1 text-xs uppercase tracking-wide text-ink-4">{label}</p>
          </div>
        ))}
      </section>

      <p className="mb-8 rounded-xl border border-line bg-raised p-4 text-sm text-ink-3">
        Invoices open from the{" "}
        <Link href="/queue" className="text-accent-ink underline-offset-2 hover:underline">
          front desk queue
        </Link>
        : bill the visit that actually happened, so a line always traces to a patient
        and an appointment.
      </p>

      <div className="overflow-x-auto rounded-xl border border-line">
        <table className="w-full text-left text-sm">
          <thead className="bg-raised text-xs uppercase tracking-wide text-ink-4">
            <tr>
              {["Invoice", "Patient", "Status", "Total", "Paid", "Outstanding", ""].map((h) => (
                <th key={h} className="px-3 py-2 font-medium">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {invoices.map((i) => (
              <tr key={i.id} className="border-t border-line">
                <td className="px-3 py-2 font-mono text-xs text-ink-2">{i.number}</td>
                <td className="px-3 py-2 text-ink-2">{i.patient_label ?? "—"}</td>
                <td className="px-3 py-2">
                  <span className={`rounded px-2 py-0.5 text-xs uppercase ${tone[i.status] ?? ""}`}>
                    {i.status.replace("_", " ")}
                  </span>
                </td>
                <td className="px-3 py-2 tabular-nums text-ink-2">
                  {money(i.total, i.currency)}
                </td>
                <td className="px-3 py-2 tabular-nums text-ink-3">
                  {money(i.amount_paid, i.currency)}
                </td>
                <td className="px-3 py-2 tabular-nums text-ink-2">
                  {money(Number(i.total) - Number(i.amount_paid), i.currency)}
                </td>
                <td className="px-3 py-2">
                  <Link
                    href={`/billing/${i.id}`}
                    className="text-accent-ink underline-offset-2 hover:underline"
                  >
                    open
                  </Link>
                </td>
              </tr>
            ))}
            {invoices.length === 0 && (
              <tr className="border-t border-line">
                <td colSpan={7} className="px-3 py-6 text-sm text-ink-4">
                  No invoices yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </main>
  );
}
