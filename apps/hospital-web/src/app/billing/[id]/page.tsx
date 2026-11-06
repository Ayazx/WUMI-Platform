import Link from "next/link";
import { notFound } from "next/navigation";
import { createServerSupabase } from "@/lib/supabase/server";
import { Nav } from "@/components/nav";
import { addInvoiceLine, issueInvoice, recordPayment, voidInvoice } from "../actions";

export const instant = false;

type Invoice = {
  id: string;
  number: string;
  status: string;
  patient_id: string;
  organization_id: string;
  currency: string;
  subtotal: number;
  total: number;
  amount_paid: number;
  outstanding: number;
  issued_at: string | null;
  void_reason: string | null;
  lines: { id: string; description: string; quantity: number; unit_price: number; amount: number }[];
  payments: { id: string; amount: number; method: string; reference: string | null; received_at: string }[];
};

type Service = { id: string; display: string; unit_price: number; category: string };

const money = (amount: number, currency = "PKR") =>
  `${currency} ${Number(amount).toLocaleString("en-PK", { minimumFractionDigits: 0 })}`;

export default async function InvoicePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ ok?: string; err?: string }>;
}) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const supabase = await createServerSupabase();

  const { data, error } = await supabase.rpc("api_get_invoice", { p_invoice_id: id });
  if (error) notFound();
  const invoice = data as Invoice;

  const { data: catalog } = await supabase.rpc("api_list_service_catalog", {
    p_organization_id: invoice.organization_id,
  });
  const services = (catalog ?? []) as Service[];

  const isDraft = invoice.status === "draft";
  const payable = invoice.status === "issued" || invoice.status === "partially_paid";

  return (
    <main className="min-h-screen bg-slate-950 p-8 text-slate-100">
      <Nav />

      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="font-mono text-xs uppercase tracking-wide text-teal-400">
            {invoice.number}
          </p>
          <h1 className="mt-1 text-2xl font-semibold">
            {money(invoice.total, invoice.currency)}{" "}
            <span className="text-sm font-normal uppercase text-slate-400">
              · {invoice.status.replace("_", " ")}
            </span>
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            paid {money(invoice.amount_paid, invoice.currency)} · outstanding{" "}
            {money(invoice.outstanding, invoice.currency)}
          </p>
        </div>
        <Link
          href={`/patients/${invoice.patient_id}`}
          className="rounded-lg border border-slate-700 px-3 py-2 text-sm text-slate-300 hover:bg-slate-800"
        >
          Patient record →
        </Link>
      </div>

      {sp.ok && (
        <p className="mb-5 rounded-lg border border-teal-900 bg-teal-950/40 px-3 py-2 text-sm text-teal-300">
          Saved.
        </p>
      )}
      {sp.err && (
        <p className="mb-5 rounded-lg border border-amber-900 bg-amber-950/40 px-3 py-2 text-sm text-amber-300">
          {sp.err}
        </p>
      )}

      <section className="mb-8 overflow-x-auto rounded-xl border border-slate-800">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-900 text-xs uppercase tracking-wide text-slate-500">
            <tr>
              {["Description", "Qty", "Unit", "Amount"].map((h) => (
                <th key={h} className="px-3 py-2 font-medium">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {invoice.lines.map((l) => (
              <tr key={l.id} className="border-t border-slate-800">
                <td className="px-3 py-2 text-slate-200">{l.description}</td>
                <td className="px-3 py-2 tabular-nums text-slate-400">{Number(l.quantity)}</td>
                <td className="px-3 py-2 tabular-nums text-slate-400">
                  {money(l.unit_price, invoice.currency)}
                </td>
                <td className="px-3 py-2 tabular-nums text-slate-200">
                  {money(l.amount, invoice.currency)}
                </td>
              </tr>
            ))}
            {invoice.lines.length === 0 && (
              <tr className="border-t border-slate-800">
                <td colSpan={4} className="px-3 py-6 text-sm text-slate-500">
                  No lines yet — add one below.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </section>

      {isDraft && (
        <div className="mb-8 grid gap-4 lg:grid-cols-2">
          <form
            action={addInvoiceLine}
            className="rounded-xl border border-slate-800 bg-slate-900 p-5"
          >
            <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-400">
              Add a line
            </h2>
            <input type="hidden" name="invoiceId" value={invoice.id} />
            <div className="grid gap-3">
              <label className="grid gap-1 text-xs uppercase tracking-wide text-slate-500">
                Service
                <select
                  name="serviceId"
                  className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100"
                >
                  {services.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.display} — {money(s.unit_price, invoice.currency)} ({s.category})
                    </option>
                  ))}
                </select>
              </label>
              <label className="grid gap-1 text-xs uppercase tracking-wide text-slate-500">
                Quantity
                <input
                  name="quantity"
                  type="number"
                  step="0.01"
                  min="0.01"
                  defaultValue="1"
                  className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100"
                />
              </label>
              <button className="w-fit rounded-lg bg-teal-600 px-4 py-2 text-sm font-semibold">
                Add line
              </button>
            </div>
          </form>

          <form
            action={issueInvoice}
            className="rounded-xl border border-slate-800 bg-slate-900 p-5"
          >
            <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-400">
              Issue
            </h2>
            <input type="hidden" name="invoiceId" value={invoice.id} />
            <p className="mb-3 text-sm text-slate-400">
              Issuing freezes the lines. Nothing can be added or edited afterwards — a
              mistake is fixed with a void and a fresh invoice.
            </p>
            <button className="rounded-lg bg-teal-600 px-4 py-2 text-sm font-semibold">
              Issue invoice
            </button>
          </form>
        </div>
      )}

      {payable && (
        <div className="mb-8 grid gap-4 lg:grid-cols-2">
          <form
            action={recordPayment}
            className="rounded-xl border border-slate-800 bg-slate-900 p-5"
          >
            <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-400">
              Take payment
            </h2>
            <input type="hidden" name="invoiceId" value={invoice.id} />
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="grid gap-1 text-xs uppercase tracking-wide text-slate-500">
                Amount
                <input
                  name="amount"
                  type="number"
                  step="0.01"
                  min="0.01"
                  max={Number(invoice.outstanding)}
                  defaultValue={Number(invoice.outstanding)}
                  className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100"
                />
              </label>
              <label className="grid gap-1 text-xs uppercase tracking-wide text-slate-500">
                Method
                <select
                  name="method"
                  className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100"
                >
                  {["cash", "card", "bank_transfer", "wallet", "other"].map((m) => (
                    <option key={m} value={m}>{m.replace("_", " ")}</option>
                  ))}
                </select>
              </label>
              <label className="grid gap-1 text-xs uppercase tracking-wide text-slate-500 sm:col-span-2">
                Reference
                <input
                  name="reference"
                  placeholder="POS slip, transfer id…"
                  className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100"
                />
              </label>
            </div>
            <button className="mt-3 rounded-lg bg-teal-600 px-4 py-2 text-sm font-semibold">
              Record payment
            </button>
          </form>

          <form
            action={voidInvoice}
            className="rounded-xl border border-slate-800 bg-slate-900 p-5"
          >
            <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-400">
              Void
            </h2>
            <input type="hidden" name="invoiceId" value={invoice.id} />
            <label className="grid gap-1 text-xs uppercase tracking-wide text-slate-500">
              Reason
              <input
                name="voidReason"
                required
                placeholder="Wrong patient"
                className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100"
              />
            </label>
            <p className="mt-2 text-xs text-slate-500">
              Only possible while no payment is recorded.
            </p>
            <button className="mt-3 rounded-lg border border-slate-700 px-4 py-2 text-sm text-slate-300 hover:bg-slate-800">
              Void invoice
            </button>
          </form>
        </div>
      )}

      <section>
        <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-slate-400">
          Payments · {invoice.payments.length}
        </h2>
        <ul className="divide-y divide-slate-800 rounded-xl border border-slate-800">
          {invoice.payments.map((p) => (
            <li key={p.id} className="flex items-center gap-3 px-4 py-3 text-sm">
              <span className="tabular-nums text-slate-200">
                {money(p.amount, invoice.currency)}
              </span>
              <span className="text-xs uppercase tracking-wide text-slate-500">{p.method}</span>
              {p.reference && <span className="text-xs text-slate-500">{p.reference}</span>}
              <span className="ml-auto text-xs text-slate-500">
                {p.received_at.slice(0, 16).replace("T", " ")}
              </span>
            </li>
          ))}
          {invoice.payments.length === 0 && (
            <li className="px-4 py-3 text-sm text-slate-500">Nothing received yet.</li>
          )}
        </ul>
      </section>

      {invoice.void_reason && (
        <p className="mt-6 text-sm text-amber-400">Voided: {invoice.void_reason}</p>
      )}
    </main>
  );
}
