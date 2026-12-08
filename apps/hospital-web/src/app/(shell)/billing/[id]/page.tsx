import { formatTimestamp } from "@/lib/clinic-time";
import styles from "@/components/ui/desk-table.module.css";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  Ban,
  CheckCircle2,
  CreditCard,
  FileText,
  Plus,
  Printer,
  User,
} from "lucide-react";
import { selectedFacility } from "@/lib/facility-context";
import { createServerSupabase } from "@/lib/supabase/server";
import { refusal } from "@/lib/errors";
import { formatMoney } from "@/lib/money.mjs";
import { Banner } from "@/components/ui/banner";
import { CopyButton } from "@/components/ui/copy-button";
import { EmptyState } from "@/components/ui/empty-state";
import { SectionCard } from "@/components/ui/section-card";
import { StatGrid, type StatItem } from "@/components/ui/stat-card";
import { StatusBadge } from "@/components/ui/status-badge";
import { SubmitButton } from "@/components/ui/submit-button";
import { addInvoiceLine, issueInvoice, voidInvoice } from "../actions";
import { PaymentSubmitForm } from "./payment-submit-form";
import { paymentMethodLabel } from "@/lib/payment-methods";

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

const OK_MESSAGES: Record<string, string> = {
  line: "Line added.",
  issued: "Invoice issued — payment can now be recorded.",
  paid: "Payment recorded.",
  voided: "Invoice voided.",
};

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

  const stats: StatItem[] = [
    {
      label: "Total",
      value: formatMoney(invoice.total, invoice.currency),
      detail: invoice.issued_at
        ? `issued ${formatTimestamp(invoice.issued_at)}`
        : "draft — editable until issued",
    },
    {
      label: "Paid",
      value: formatMoney(invoice.amount_paid, invoice.currency),
      detail: `${invoice.payments.length} payment${invoice.payments.length === 1 ? "" : "s"} recorded`,
      tone: "accent",
    },
    {
      label: "Outstanding",
      // A void invoice is owed by nobody (D129): the patient portal already says so.
      value: invoice.status === "void" ? "Voided" : formatMoney(invoice.outstanding, invoice.currency),
      detail: invoice.status === "void" ? "nothing is owed" : "balance due",
      tone:
        invoice.status === "void"
          ? "danger"
          : Number(invoice.outstanding) > 0
            ? "warn"
            : "default",
    },
    {
      label: "Line items",
      value: invoice.lines.length,
      detail: invoice.lines.length === 1 ? "charge" : "charges",
    },
  ];

  return (
    <div>
      <header className="mb-8 border-b border-line pb-6">
        <Link
          href="/billing"
          className="mb-3 inline-flex items-center gap-1.5 text-xs font-medium text-ink-3 transition-colors hover:text-ink"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Back to invoices</span>
        </Link>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0">
            <div className="mb-1.5 flex items-center gap-2">
              <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-accent-ink">
                {invoice.number}
              </p>
              <CopyButton value={invoice.number} label="Copy invoice number" />
            </div>
            <h1 className="flex flex-wrap items-center gap-3 text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
              <span className="font-mono tabular-nums">
                {formatMoney(invoice.total, invoice.currency)}
              </span>
              <StatusBadge status={invoice.status} />
            </h1>
            <p className="mt-1.5 text-sm text-ink-3">
              paid {formatMoney(invoice.amount_paid, invoice.currency)} ·{" "}
              {invoice.status === "void" ? "voided, nothing owed" : <>outstanding {formatMoney(invoice.outstanding, invoice.currency)}</>}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            {(isDraft || payable) && (
              <a href={isDraft ? (invoice.lines.length ? "#issue-heading" : "#new-line-heading") : "#payment-entry"} className="rounded-[var(--radius-sm)] bg-accent px-3.5 py-2 text-sm font-semibold text-accent-fg">
                {isDraft ? (invoice.lines.length ? "Review and issue" : "Add a charge") : "Record payment"}
              </a>
            )}
            <Link
              href={`/billing/${invoice.id}/receipt`}
              className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-line-strong bg-raised px-3.5 py-2 text-xs font-semibold text-ink-2 transition-colors hover:bg-hover hover:text-ink"
            >
              <Printer className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{invoice.amount_paid > 0 ? "View receipt" : "View statement"}</span>
            </Link>
            <Link
              href={`/patients/${invoice.patient_id}`}
              className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-line-strong bg-raised px-3.5 py-2 text-xs font-semibold text-ink-2 transition-colors hover:bg-hover hover:text-ink"
            >
              <User className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Patient record</span>
            </Link>
          </div>
        </div>
      </header>

      {sp.ok && <Banner tone="success">{OK_MESSAGES[sp.ok] ?? "Saved."}</Banner>}
      {sp.err && <Banner tone="warn">{refusal(sp.err)}</Banner>}
      {catalogError && <Banner tone="warn">{refusal(catalogError.message)}</Banner>}
      {invoice.void_reason && <Banner tone="danger">Voided: {invoice.void_reason}</Banner>}

      <StatGrid items={stats} />

      <SectionCard
        title="Line items"
        titleId="lines-heading"
        description={
          isDraft
            ? "Draft lines can still be added before issuing this invoice."
            : "Issued charges are final. Corrections require voiding the invoice and issuing a new one."
        }
        noPadding
        className="mb-8"
      >
        <div role="region" aria-label="Invoice charges" tabIndex={0} className="overflow-x-auto">
          <table aria-label="Invoice charges" className={`${styles.table} w-full text-left text-sm`}>
            <thead className="border-b border-line bg-sunken/60 text-xs uppercase tracking-wide text-ink-4">
              <tr>
                {["Description", "Qty", "Unit", "Amount"].map((h) => (
                  <th scope="col" key={h} className="px-4 py-3 font-medium">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {invoice.lines.map((l) => (
                <tr key={l.id} className="transition-colors hover:bg-hover/60">
                  <td data-wide="true" data-label="Description" className="px-4 py-3 font-medium text-ink-2">{l.description}</td>
                  <td data-label="Quantity" className="px-4 py-3 font-mono tabular-nums text-ink-3">
                    {Number(l.quantity)}
                  </td>
                  <td data-label="Unit price" className="px-4 py-3 font-mono tabular-nums text-ink-3">
                    {formatMoney(l.unit_price, invoice.currency)}
                  </td>
                  <td data-label="Amount" className="px-4 py-3 font-mono font-medium tabular-nums text-ink">
                    {formatMoney(l.amount, invoice.currency)}
                  </td>
                </tr>
              ))}
              {invoice.lines.length === 0 && (
                <tr>
                  <td colSpan={4}>
                    <EmptyState
                      icon={<FileText className="h-5 w-5" aria-hidden="true" />}
                      title="No charges recorded"
                      description={isDraft ? "Choose a service below to add the first charge." : "This invoice has no recorded charges."}
                    />
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </SectionCard>

      {isDraft && (
        <div className="mb-8 grid gap-6 lg:grid-cols-2">
          <SectionCard
            title="Add a charge"
            titleId="new-line-heading" className="scroll-mt-24"
            description="Add a catalog service and quantity to this draft invoice."
          >
            <form action={addInvoiceLine} className="grid gap-4">
              <input type="hidden" name="invoiceId" value={invoice.id} />
              {/* A new facility has no price list yet: the line RPC also takes a typed description and price. */}
              {services.length === 0 ? (
                <>
                  <p className="text-sm text-ink-3">This facility has no service price list yet. Enter the charge directly.</p>
                  <label className="grid gap-1.5 text-xs font-medium uppercase tracking-wide text-ink-4">
                    Description
                    <input
                      name="description"
                      required
                      maxLength={200}
                      placeholder="General consultation"
                      className="rounded-[var(--radius-sm)] border border-line-strong bg-surface px-3 py-2 text-sm font-normal normal-case tracking-normal text-ink"
                    />
                  </label>
                  <label className="grid gap-1.5 text-xs font-medium uppercase tracking-wide text-ink-4">
                    Unit price ({invoice.currency})
                    <input
                      name="unitPrice"
                      type="number"
                      required
                      step="0.01"
                      min="0"
                      className="rounded-[var(--radius-sm)] border border-line-strong bg-surface px-3 py-2 font-mono text-sm font-normal normal-case tracking-normal text-ink"
                    />
                  </label>
                </>
              ) : (
              <label className="grid gap-1.5 text-xs font-medium uppercase tracking-wide text-ink-4">
                Service
                <select
                  name="serviceId"
                  className="rounded-[var(--radius-sm)] border border-line-strong bg-surface px-3 py-2 text-sm font-normal normal-case tracking-normal text-ink"
                >
                  {services.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.display} — {formatMoney(s.unit_price, invoice.currency)} ({s.category})
                    </option>
                  ))}
                </select>
              </label>
              )}
              <label className="grid gap-1.5 text-xs font-medium uppercase tracking-wide text-ink-4">
                Quantity
                <input
                  name="quantity"
                  type="number"
                  step="0.01"
                  min="0.01"
                  defaultValue="1"
                  className="rounded-[var(--radius-sm)] border border-line-strong bg-surface px-3 py-2 font-mono text-sm font-normal normal-case tracking-normal text-ink"
                />
              </label>
              <SubmitButton className="inline-flex w-fit items-center gap-1.5 rounded-[var(--radius-sm)] bg-accent px-4 py-2 text-sm font-semibold hover:bg-accent-hover">
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Add line</span>
              </SubmitButton>
            </form>
          </SectionCard>

          <SectionCard
            title="Issue this invoice"
            titleId="issue-heading" className="scroll-mt-24"
            description="Freeze line items and open this invoice for payment."
          >
            <form action={issueInvoice} className="flex h-full flex-col justify-between gap-4">
              <input type="hidden" name="invoiceId" value={invoice.id} />
              <p className="text-sm leading-relaxed text-ink-3">
                Issuing freezes the lines. Nothing can be added or edited afterwards — a mistake is
                fixed with a void and a fresh invoice.
              </p>
              {!invoice.lines.length && <p className="text-sm font-medium text-ink-2">Add a charge before issuing.</p>}
              <SubmitButton disabled={!invoice.lines.length} className="inline-flex w-fit items-center gap-1.5 rounded-[var(--radius-sm)] bg-accent px-4 py-2 text-sm font-semibold text-accent-fg hover:bg-accent-hover">
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                <span>Issue invoice</span>
              </SubmitButton>
            </form>
          </SectionCard>
        </div>
      )}

      {payable && (
        <div className="mb-8 grid gap-6 lg:grid-cols-2">
          <div id="payment-entry" className="scroll-mt-24"><PaymentSubmitForm
            invoiceId={invoice.id}
            outstanding={Number(invoice.outstanding)}
          /></div>

          {Number(invoice.amount_paid) === 0 && <SectionCard
            title="Correct an issued invoice"
            titleId="void-heading"
            description="Cancel this invoice if it was issued in error."
          >
            <details><summary className="mb-3 cursor-pointer rounded-[var(--radius-sm)] px-2 py-2 text-sm text-danger">Void this invoice</summary>
            <form action={voidInvoice} className="grid gap-4">
              <input type="hidden" name="invoiceId" value={invoice.id} />
              <label className="grid gap-1.5 text-xs font-medium uppercase tracking-wide text-ink-4">
                Reason
                <input
                  name="voidReason"
                  required
                  placeholder="Wrong patient"
                  className="rounded-[var(--radius-sm)] border border-line-strong bg-surface px-3 py-2 text-sm font-normal normal-case tracking-normal text-ink"
                />
              </label>
              <p className="text-xs text-ink-4">Only possible while no payment is recorded.</p>
              <SubmitButton className="inline-flex w-fit items-center gap-1.5 rounded-[var(--radius-sm)] border border-danger/40 bg-danger-surface px-4 py-2 text-sm font-semibold text-danger hover:bg-danger/20">
                <Ban className="h-4 w-4" aria-hidden="true" />
                <span>Confirm void invoice</span>
              </SubmitButton>
            </form>
            </details>
          </SectionCard>}
        </div>
      )}

      <SectionCard
        title={`Payments · ${invoice.payments.length}`}
        titleId="payments-heading"
        description="Chronological log of all payments posted against this invoice."
        noPadding
      >
        {invoice.payments.length === 0 ? (
          <EmptyState
            icon={<CreditCard className="h-5 w-5" aria-hidden="true" />}
            title="Nothing received yet."
            description="Recorded payments appear here with method, reference, and timestamp."
          />
        ) : (
          <ul className="divide-y divide-line">
            {invoice.payments.map((p) => (
              <li
                key={p.id}
                className="flex flex-wrap items-center gap-3 px-5 py-3.5 text-sm transition-colors hover:bg-hover/60"
              >
                <span className="font-mono font-semibold tabular-nums text-ink">
                  {formatMoney(p.amount, invoice.currency)}
                </span>
                <span className="rounded-[var(--radius-sm)] border border-line bg-sunken px-2 py-0.5 font-mono text-[11px] uppercase tracking-wide text-ink-3">
                  {paymentMethodLabel(p.method)}
                </span>
                {p.reference && <span className="text-xs text-ink-3">{p.reference}</span>}
                <span className="ms-auto font-mono text-xs text-ink-4">
                  {formatTimestamp(p.received_at)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </SectionCard>
    </div>
  );
}
