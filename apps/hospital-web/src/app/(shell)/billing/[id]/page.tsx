import Link from "next/link";
import { notFound } from "next/navigation";
import { selectedFacility } from "@/lib/facility-context";
import { createServerSupabase } from "@/lib/supabase/server";
import { refusal } from "@/lib/errors";
import { formatMoney } from "@/lib/money.mjs";
import { Banner } from "@/components/ui/banner";
import { StatusBadge } from "@/components/ui/status-badge";
import { SubmitButton } from "@/components/ui/submit-button";
import { addInvoiceLine, issueInvoice, voidInvoice } from "../actions";
import { PaymentSubmitForm } from "./payment-submit-form";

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

export default async function InvoicePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ ok?: string; err?: string }>;
}) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const supabase = await createServerSupabase();

  const facility = await selectedFacility(supabase);
  if (!facility) {
    return <Banner tone="danger">{refusal("not_authorized")}</Banner>;
  }

  const { data, error } = await supabase.rpc("api_get_invoice", { p_invoice_id: id });
  if (error) {
    return <Banner tone="danger">{refusal(error.message)}</Banner>;
  }
  if (!data) notFound();
  const invoice = data as Invoice;
  if (invoice.organization_id !== facility.organization_id) {
    return <Banner tone="danger">{refusal("not_authorized")}</Banner>;
  }

  const { data: catalog, error: catalogError } = await supabase.rpc("api_list_service_catalog", {
    p_organization_id: invoice.organization_id,
  });
  const services = (catalog ?? []) as Service[];

  const isDraft = invoice.status === "draft";
  const payable = invoice.status === "issued" || invoice.status === "partially_paid";

  return (
    <div>

      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="font-mono text-xs uppercase tracking-wide text-accent-ink">
            {invoice.number}
          </p>
          <h1 className="mt-1 flex flex-wrap items-center gap-2 text-2xl font-semibold">
            {formatMoney(invoice.total, invoice.currency)}
            <StatusBadge status={invoice.status} />
          </h1>
          <p className="mt-1 text-sm text-ink-3">
            paid {formatMoney(invoice.amount_paid, invoice.currency)} · outstanding{" "}
            {formatMoney(invoice.outstanding, invoice.currency)}
          </p>
        </div>
        <div className="flex gap-2">
          <Link
            href={`/billing/${invoice.id}/receipt`}
            className="rounded-lg border border-line-strong px-3 py-2 text-sm text-ink-2 hover:bg-raised"
          >
            Receipt →
          </Link>
          <Link
            href={`/patients/${invoice.patient_id}`}
            className="rounded-lg border border-line-strong px-3 py-2 text-sm text-ink-2 hover:bg-raised"
          >
            Patient record →
          </Link>
        </div>
      </div>

      {sp.ok && (
        <p
          role="status"
          className="mb-5 rounded-lg border border-accent/30 bg-accent-surface/40 px-3 py-2 text-sm text-accent-ink"
        >
          {{
            line: "Line added.",
            issued: "Invoice issued — payment can now be recorded.",
            paid: "Payment recorded.",
            voided: "Invoice voided.",
          }[sp.ok] ?? "Saved."}
        </p>
      )}
      {sp.err && <Banner tone="warn">{refusal(sp.err)}</Banner>}
      {catalogError && <Banner tone="warn">{refusal(catalogError.message)}</Banner>}

      <section className="mb-8 overflow-x-auto rounded-xl border border-line">
        <table className="w-full text-left text-sm">
          <thead className="bg-raised text-xs uppercase tracking-wide text-ink-4">
            <tr>
              {["Description", "Qty", "Unit", "Amount"].map((h) => (
                <th key={h} className="px-3 py-2 font-medium">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {invoice.lines.map((l) => (
              <tr key={l.id} className="border-t border-line">
                <td className="px-3 py-2 text-ink-2">{l.description}</td>
                <td className="px-3 py-2 tabular-nums text-ink-3">{Number(l.quantity)}</td>
                <td className="px-3 py-2 tabular-nums text-ink-3">
                  {formatMoney(l.unit_price, invoice.currency)}
                </td>
                <td className="px-3 py-2 tabular-nums text-ink-2">
                  {formatMoney(l.amount, invoice.currency)}
                </td>
              </tr>
            ))}
            {invoice.lines.length === 0 && (
              <tr className="border-t border-line">
                <td colSpan={4} className="px-3 py-6 text-sm text-ink-4">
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
            className="rounded-xl border border-line bg-raised p-5"
          >
            <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-ink-3">
              Add a line
            </h2>
            <input type="hidden" name="invoiceId" value={invoice.id} />
            <div className="grid gap-3">
              <label className="grid gap-1 text-xs uppercase tracking-wide text-ink-4">
                Service
                <select
                  name="serviceId"
                  className="rounded-lg border border-line-strong bg-surface px-3 py-2 text-sm text-ink"
                >
                  {services.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.display} — {formatMoney(s.unit_price, invoice.currency)} ({s.category})
                    </option>
                  ))}
                </select>
              </label>
              <label className="grid gap-1 text-xs uppercase tracking-wide text-ink-4">
                Quantity
                <input
                  name="quantity"
                  type="number"
                  step="0.01"
                  min="0.01"
                  defaultValue="1"
                  className="rounded-lg border border-line-strong bg-surface px-3 py-2 text-sm text-ink"
                />
              </label>
              <SubmitButton className="w-fit rounded-lg bg-accent px-4 py-2 text-sm font-semibold">
                Add line
              </SubmitButton>
            </div>
          </form>

          <form
            action={issueInvoice}
            className="rounded-xl border border-line bg-raised p-5"
          >
            <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-ink-3">
              Issue
            </h2>
            <input type="hidden" name="invoiceId" value={invoice.id} />
            <p className="mb-3 text-sm text-ink-3">
              Issuing freezes the lines. Nothing can be added or edited afterwards — a
              mistake is fixed with a void and a fresh invoice.
            </p>
            <SubmitButton className="rounded-lg bg-accent px-4 py-2 text-sm font-semibold">
              Issue invoice
            </SubmitButton>
          </form>
        </div>
      )}

      {payable && (
        <div className="mb-8 grid gap-4 lg:grid-cols-2">
          <PaymentSubmitForm
            invoiceId={invoice.id}
            outstanding={Number(invoice.outstanding)}
          />

          <form
            action={voidInvoice}
            className="rounded-xl border border-line bg-raised p-5"
          >
            <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-ink-3">
              Void
            </h2>
            <input type="hidden" name="invoiceId" value={invoice.id} />
            <label className="grid gap-1 text-xs uppercase tracking-wide text-ink-4">
              Reason
              <input
                name="voidReason"
                required
                placeholder="Wrong patient"
                className="rounded-lg border border-line-strong bg-surface px-3 py-2 text-sm text-ink"
              />
            </label>
            <p className="mt-2 text-xs text-ink-4">
              Only possible while no payment is recorded.
            </p>
            <SubmitButton className="mt-3 rounded-lg border border-line-strong px-4 py-2 text-sm text-ink-2 hover:bg-raised">
              Void invoice
            </SubmitButton>
          </form>
        </div>
      )}

      <section>
        <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-ink-3">
          Payments · {invoice.payments.length}
        </h2>
        <ul className="divide-y divide-line rounded-xl border border-line">
          {invoice.payments.map((p) => (
            <li key={p.id} className="flex items-center gap-3 px-4 py-3 text-sm">
              <span className="tabular-nums text-ink-2">
                {formatMoney(p.amount, invoice.currency)}
              </span>
              <span className="text-xs uppercase tracking-wide text-ink-4">{p.method}</span>
              {p.reference && <span className="text-xs text-ink-4">{p.reference}</span>}
              <span className="ms-auto text-xs text-ink-4">
                {p.received_at.slice(0, 16).replace("T", " ")}
              </span>
            </li>
          ))}
          {invoice.payments.length === 0 && (
            <li className="px-4 py-3 text-sm text-ink-4">Nothing received yet.</li>
          )}
        </ul>
      </section>

      {invoice.void_reason && (
        <p className="mt-6 text-sm text-warn">Voided: {invoice.void_reason}</p>
      )}
    </div>
  );
}
