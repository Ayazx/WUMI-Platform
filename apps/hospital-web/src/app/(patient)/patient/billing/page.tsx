import { Receipt } from "lucide-react";
import { MotionEnter } from "@/components/motion/motion-enter";
import {
  formatShortDate,
  readCachedPatientContext,
} from "@/components/patient/patient-data";
import { PrintButton } from "@/components/print-button";
import { Banner } from "@/components/ui/banner";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { StatusBadge } from "@/components/ui/status-badge";
import { refusal } from "@/lib/errors";
import { formatMoney } from "@/lib/money.mjs";
import { createServerSupabase } from "@/lib/supabase/server";

export const instant = false;

type InvoiceRow = {
  id: string;
  number: string;
  status: string;
  currency: string;
  subtotal: number;
  total: number;
  amount_paid: number;
  issued_at: string | null;
  created_at: string;
};

type InvoiceLineRow = {
  id: string;
  invoice_id: string;
  description: string;
  quantity: number;
  unit_price: number;
  amount: number;
};

export default async function PatientBillingPage() {
  const ctx = await readCachedPatientContext();
  const patient = ctx?.patient ?? null;
  const supabase = await createServerSupabase();

  let invoices: InvoiceRow[] = [];
  const linesByInvoice = new Map<string, InvoiceLineRow[]>();
  let loadError: string | null = null;

  if (patient) {
    const invRes = await supabase
      .from("invoices")
      .select(
        "id, number, status, currency, subtotal, total, amount_paid, issued_at, created_at",
      )
      .eq("patient_id", patient.id)
      .neq("status", "draft")
      .order("issued_at", { ascending: false, nullsFirst: false })
      .order("created_at", { ascending: false })
      .limit(50);

    if (invRes.error) {
      loadError = invRes.error.message;
    } else {
      invoices = (invRes.data ?? []) as InvoiceRow[];
      if (invoices.length > 0) {
        const linesRes = await supabase
          .from("invoice_lines")
          .select("id, invoice_id, description, quantity, unit_price, amount")
          .in(
            "invoice_id",
            invoices.map((i) => i.id),
          )
          .order("created_at", { ascending: true });

        for (const line of (linesRes.data ?? []) as InvoiceLineRow[]) {
          const arr = linesByInvoice.get(line.invoice_id) ?? [];
          arr.push(line);
          linesByInvoice.set(line.invoice_id, arr);
        }
      }
    }
  }

  const totalBilled = invoices
    .filter((i) => i.status !== "void")
    .reduce((sum, i) => sum + Number(i.total ?? 0), 0);
  const totalPaid = invoices
    .filter((i) => i.status !== "void")
    .reduce((sum, i) => sum + Number(i.amount_paid ?? 0), 0);
  const totalBalance = Math.max(0, totalBilled - totalPaid);
  const primaryCurrency = invoices[0]?.currency?.trim() || "PKR";

  return (
    <div className="space-y-8">
      <PageHeader
        kicker="Billing & Payments"
        title="Invoices & Receipts"
        subtitle="Itemized clinic, laboratory, and pharmacy invoices issued under your record with printable receipts."
        actions={<PrintButton label="Print receipt" />}
      />

      {loadError && <Banner tone="warn">{refusal(loadError)}</Banner>}

      {!patient ? (
        <SectionCard>
          <EmptyState
            icon={<Receipt className="h-5 w-5" aria-hidden="true" />}
            title="No patient record linked yet"
            description="Complete your profile or claim a walk-in clinic record to view your invoices and payment receipts."
            actionHref="/patient/profile"
            actionLabel="Go to Profile & Claim"
          />
        </SectionCard>
      ) : invoices.length === 0 ? (
        <SectionCard>
          <EmptyState
            icon={<Receipt className="h-5 w-5" aria-hidden="true" />}
            title="No invoices issued yet"
            description="When a participating clinic or laboratory issues an invoice for your visit, itemized receipts will appear here."
          />
        </SectionCard>
      ) : (
        <MotionEnter>
          <div className="mb-6 grid gap-4 sm:grid-cols-3">
            <div className="rounded-[var(--radius-md)] border border-line bg-raised p-4 shadow-[var(--lift-sm)]">
              <p className="text-xs font-medium text-ink-3">Total billed</p>
              <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-ink">
                {formatMoney(totalBilled, primaryCurrency)}
              </p>
            </div>
            <div className="rounded-[var(--radius-md)] border border-line bg-raised p-4 shadow-[var(--lift-sm)]">
              <p className="text-xs font-medium text-ink-3">Total paid</p>
              <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-success">
                {formatMoney(totalPaid, primaryCurrency)}
              </p>
            </div>
            <div className="rounded-[var(--radius-md)] border border-line bg-raised p-4 shadow-[var(--lift-sm)]">
              <p className="text-xs font-medium text-ink-3">Outstanding balance</p>
              <p
                className={`mt-1.5 font-mono text-2xl font-semibold tabular-nums ${
                  totalBalance > 0 ? "text-warn" : "text-ink"
                }`}
              >
                {formatMoney(totalBalance, primaryCurrency)}
              </p>
            </div>
          </div>

          <div className="space-y-4">
            {invoices.map((inv) => {
              const lines = linesByInvoice.get(inv.id) ?? [];
              const currency = inv.currency?.trim() || "PKR";
              const balance = Math.max(
                0,
                Number(inv.total ?? 0) - Number(inv.amount_paid ?? 0),
              );

              return (
                <SectionCard
                  key={inv.id}
                  title={`Invoice ${inv.number}`}
                  description={`Issued ${formatShortDate(inv.issued_at ?? inv.created_at)}`}
                  action={
                    <div className="flex items-center gap-2.5">
                      <StatusBadge status={inv.status} />
                      <PrintButton label="Print receipt" />
                    </div>
                  }
                >
                  {lines.length > 0 && (
                    <div className="mb-4 overflow-x-auto rounded-[var(--radius-sm)] border border-line">
                      <table className="w-full border-collapse text-left text-xs">
                        <caption className="sr-only">
                          Line items for invoice {inv.number}
                        </caption>
                        <thead>
                          <tr className="border-b border-line bg-band/30 font-mono text-[10px] uppercase tracking-wider text-ink-3">
                            <th scope="col" className="px-4 py-2 font-semibold">
                              Service / Item
                            </th>
                            <th scope="col" className="px-4 py-2 text-right font-semibold">
                              Qty
                            </th>
                            <th scope="col" className="px-4 py-2 text-right font-semibold">
                              Unit Price
                            </th>
                            <th scope="col" className="px-4 py-2 text-right font-semibold">
                              Amount
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-line">
                          {lines.map((line) => (
                            <tr key={line.id}>
                              <td className="px-4 py-2 font-medium text-ink">
                                {line.description}
                              </td>
                              <td className="px-4 py-2 text-right font-mono tabular-nums text-ink-2">
                                {line.quantity}
                              </td>
                              <td className="px-4 py-2 text-right font-mono tabular-nums text-ink-2">
                                {formatMoney(Number(line.unit_price), currency)}
                              </td>
                              <td className="px-4 py-2 text-right font-mono font-semibold tabular-nums text-ink">
                                {formatMoney(Number(line.amount), currency)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}

                  <dl className="grid gap-3 rounded-[var(--radius-sm)] border border-line bg-sunken/50 px-4 py-3 text-xs sm:grid-cols-3">
                    <div>
                      <dt className="font-mono text-[10px] uppercase tracking-[0.1em] text-ink-3">
                        Invoice total
                      </dt>
                      <dd className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-ink">
                        {formatMoney(Number(inv.total ?? 0), currency)}
                      </dd>
                    </div>
                    <div>
                      <dt className="font-mono text-[10px] uppercase tracking-[0.1em] text-ink-3">
                        Amount paid
                      </dt>
                      <dd className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-success">
                        {formatMoney(Number(inv.amount_paid ?? 0), currency)}
                      </dd>
                    </div>
                    <div>
                      <dt className="font-mono text-[10px] uppercase tracking-[0.1em] text-ink-3">
                        Balance due
                      </dt>
                      <dd
                        className={`mt-0.5 font-mono text-sm font-semibold tabular-nums ${
                          balance > 0 ? "text-warn" : "text-ink"
                        }`}
                      >
                        {formatMoney(balance, currency)}
                      </dd>
                    </div>
                  </dl>
                </SectionCard>
              );
            })}
          </div>
        </MotionEnter>
      )}
    </div>
  );
}
