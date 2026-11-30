import Link from "next/link";
import { selectedFacility } from "@/lib/facility-context";
import { createServerSupabase } from "@/lib/supabase/server";
import { refusal } from "@/lib/errors";
import { formatMoney } from "@/lib/money.mjs";
import { Banner } from "@/components/ui/banner";
import { StatusBadge } from "@/components/ui/status-badge";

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

export default async function BillingPage({
  searchParams,
}: {
  searchParams: Promise<{ err?: string; status?: string }>;
}) {
  const sp = await searchParams;
  const supabase = await createServerSupabase();

  const facility = await selectedFacility(supabase);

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
    <div>

      <h1 className="mb-1 text-2xl font-semibold">Billing</h1>
      <p className="mb-6 text-sm text-ink-3">
        {facility?.name ?? "No facility"} · every invoice is a draft until issued, and
        issued invoices never change — corrections are a void and a new invoice.
      </p>

      {sp.err && <Banner tone="warn">{refusal(sp.err)}</Banner>}
      {error && <Banner tone="danger">{refusal(error.message)}</Banner>}

      <section className="mb-8 grid gap-4 sm:grid-cols-3">
        {[
          ["outstanding", formatMoney(outstanding, "PKR")],
          ["collected", formatMoney(collected, "PKR")],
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
                  <StatusBadge status={i.status} />
                </td>
                <td className="px-3 py-2 tabular-nums text-ink-2">
                  {formatMoney(i.total, i.currency)}
                </td>
                <td className="px-3 py-2 tabular-nums text-ink-3">
                  {formatMoney(i.amount_paid, i.currency)}
                </td>
                <td className="px-3 py-2 tabular-nums text-ink-2">
                  {formatMoney(Number(i.total) - Number(i.amount_paid), i.currency)}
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
    </div>
  );
}
