import { notFound } from "next/navigation";
import { selectedFacility } from "@/lib/facility-context";
import { createServerSupabase } from "@/lib/supabase/server";
import { refusal } from "@/lib/errors";
import { Banner } from "@/components/ui/banner";
import { PrintButton } from "@/components/print-button";
import { formatMoney } from "@/lib/money.mjs";

export const instant = false;

type Line = { id: string; description: string; quantity: number; unit_price: number; amount: number };
// The RPC calls it received_at. Reading a field that does not exist is how a receipt printed a
// dash where the time of payment belongs.
type Payment = { id: string; amount: number; method: string; reference: string | null; received_at: string };

type Invoice = {
  id: string;
  number: string;
  status: string;
  currency: string;
  issued_at: string | null;
  lines: Line[];
  payments: Payment[];
  total: number;
  amount_paid: number;
  outstanding: number;
  patient_id: string;
  organization_id: string;
};

const when = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString("en-PK", { dateStyle: "medium", timeStyle: "short" }) : "—";

/**
 * The receipt is a VIEW of the invoice as of its payments — deliberately no receipts table,
 * because a second copy of the same money facts is a second place for them to disagree.
 * Correcting a payment or voiding the invoice changes what this prints; that is the point.
 *
 * Printing is the only affordance: a receipt that cannot leave the screen is not a receipt.
 */
export default async function ReceiptPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createServerSupabase();

  const facility = await selectedFacility(supabase);
  if (!facility) {
    return (
      <main className="mx-auto max-w-2xl p-8 text-ink">
        <Banner tone="danger">{refusal("not_authorized")}</Banner>
      </main>
    );
  }

  const { data, error } = await supabase.rpc("api_get_invoice", { p_invoice_id: id });
  if (error) {
    return (
      <main className="mx-auto max-w-2xl p-8 text-ink">
        <Banner tone="danger">{refusal(error.message)}</Banner>
      </main>
    );
  }
  const invoice = (data ?? null) as Invoice | null;
  if (!invoice) notFound();
  if (invoice.organization_id !== facility.organization_id) {
    return (
      <main className="mx-auto max-w-2xl p-8 text-ink">
        <Banner tone="danger">{refusal("not_authorized")}</Banner>
      </main>
    );
  }

  const { data: patient, error: patientError } = await supabase.rpc("api_get_patient_record", {
    p_patient_id: invoice.patient_id,
  });
  const person = (patient ?? {}) as Record<string, string>;
  const name = [person.given_name, person.family_name].filter(Boolean).join(" ");

  return (
    <main className="mx-auto max-w-2xl bg-surface p-8 text-ink print:p-0">
      <div className="mb-6 flex items-center justify-between print:hidden">
        <a href={`/billing/${invoice.id}`} className="text-xs text-accent-ink underline">
          ← Invoice
        </a>
        <PrintButton />
      </div>

      <header className="mb-6 border-b border-line pb-4">
        <p className="text-xs uppercase tracking-[0.2em] text-accent-ink">Wumi Health</p>
        <h1 className="mt-1 text-xl font-semibold">
          {invoice.amount_paid > 0 ? "Receipt" : "Statement"} {invoice.number}
        </h1>
        <p className="mt-1 text-sm text-ink-3">
          {when(invoice.issued_at)} · {invoice.status}
          {invoice.status === "void" && " — this invoice was voided"}
        </p>
      </header>

      {patientError && <Banner tone="warn">{refusal(patientError.message)}</Banner>}

      <section className="mb-6 text-sm">
        <p className="text-xs uppercase tracking-wide text-ink-4">Patient</p>
        <p className="font-medium">{name || "—"}</p>
        <p className="font-mono text-xs text-ink-3">{person.app_id ?? ""}</p>
      </section>

      <table className="mb-6 w-full text-left text-sm">
        <thead className="border-b border-line text-xs uppercase tracking-wide text-ink-4">
          <tr>
            <th className="py-2 font-medium">Item</th>
            <th className="py-2 text-right font-medium">Qty</th>
            <th className="py-2 text-right font-medium">Unit</th>
            <th className="py-2 text-right font-medium">Amount</th>
          </tr>
        </thead>
        <tbody>
          {invoice.lines.map((l) => (
            <tr key={l.id} className="border-b border-line/60">
              <td className="py-2">{l.description}</td>
              <td className="py-2 text-right tabular-nums">{Number(l.quantity)}</td>
              <td className="py-2 text-right tabular-nums">{formatMoney(l.unit_price, invoice.currency)}</td>
              <td className="py-2 text-right tabular-nums">{formatMoney(l.amount, invoice.currency)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <dl className="ms-auto grid w-64 gap-1 text-sm">
        <div className="flex justify-between">
          <dt className="text-ink-3">Total</dt>
          <dd className="tabular-nums">{formatMoney(invoice.total, invoice.currency)}</dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-ink-3">Paid</dt>
          <dd className="tabular-nums">{formatMoney(invoice.amount_paid, invoice.currency)}</dd>
        </div>
        <div className="flex justify-between border-t border-line pt-1 font-semibold">
          <dt>Balance</dt>
          <dd className="tabular-nums">{formatMoney(invoice.outstanding, invoice.currency)}</dd>
        </div>
      </dl>

      <section className="mt-8 text-sm">
        <h2 className="mb-2 text-xs uppercase tracking-wide text-ink-4">Payments</h2>
        {invoice.payments.length === 0 ? (
          <p className="text-ink-3">No payment recorded against this invoice.</p>
        ) : (
          <ul className="grid gap-1">
            {invoice.payments.map((p) => (
              <li key={p.id} className="flex justify-between border-b border-line/60 py-1">
                <span className="text-ink-2">
                  {when(p.received_at)} · {p.method}
                  {p.reference ? ` · ${p.reference}` : ""}
                </span>
                <span className="tabular-nums">{formatMoney(p.amount, invoice.currency)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <p className="mt-8 text-xs text-ink-4">
        Printed from the invoice as recorded. Correcting a payment or voiding the invoice changes
        what this receipt shows.
      </p>
    </main>
  );
}
