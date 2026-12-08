import Link from "next/link";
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
import { RetryPatientLoad } from "@/components/patient/retry-patient-load";
import { StatusBadge } from "@/components/ui/status-badge";
import { refusal } from "@/lib/errors";
import { formatMoney } from "@/lib/money.mjs";
import { createServerSupabase } from "@/lib/supabase/server";

export const instant = false;

type InvoiceRow = {
  id: string;
  number: string;
  organization_id: string;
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

export default async function PatientBillingPage({
  searchParams,
}: {
  searchParams: Promise<{ invoice?: string }>;
}) {
  const { invoice: selectedId } = await searchParams;
  const ctx = await readCachedPatientContext();
  const patient = ctx?.patient ?? null;
  const supabase = await createServerSupabase();

  let invoices: InvoiceRow[] = [];
  const linesByInvoice = new Map<string, InvoiceLineRow[]>();
  let loadError: string | null = null;

  const facilityNames = new Map<string, string>();
  let lineError = false;
  if (patient) {
    const list = supabase
      .from("invoices")
      .select(
        "id, organization_id, number, status, currency, subtotal, total, amount_paid, issued_at, created_at",
      )
      .eq("patient_id", patient.id)
      .neq("status", "draft");
    const [invoiceResult, directory] = await Promise.all([
      (selectedId ? list.eq("id", selectedId) : list)
        .order("issued_at", { ascending: false, nullsFirst: false })
        .order("created_at", { ascending: false })
        .limit(50),
      supabase.rpc("api_search_consent_grantees", {
        p_query: "",
        p_grantee_type: "facility",
      }),
    ]);
    if (invoiceResult.error) loadError = invoiceResult.error.message;
    else invoices = (invoiceResult.data ?? []) as InvoiceRow[];
    if (!directory.error && Array.isArray(directory.data)) {
      for (const facility of directory.data) {
        if (
          facility.grantee_type === "facility" &&
          facility.id &&
          facility.label
        )
          facilityNames.set(facility.id, facility.label);
      }
    }
    if (selectedId && invoices.length === 1) {
      const lines = await supabase
        .from("invoice_lines")
        .select("id, invoice_id, description, quantity, unit_price, amount")
        .eq("invoice_id", invoices[0].id)
        .order("created_at", { ascending: true });
      lineError = Boolean(lines.error);
      linesByInvoice.set(
        invoices[0].id,
        (lines.data ?? []) as InvoiceLineRow[],
      );
    }
  }

  const groups = [
    {
      name: "Balance due",
      rows: invoices.filter((i) => i.status !== "paid" && i.status !== "void"),
    },
    { name: "Paid", rows: invoices.filter((i) => i.status === "paid") },
    { name: "Voided", rows: invoices.filter((i) => i.status === "void") },
  ];

  return (
    <div className="space-y-8">
      <PageHeader
        title={selectedId ? "Invoice details" : "My bills and receipts"}
        subtitle={
          selectedId
            ? undefined
            : "Review a bill or open a receipt to print it."
        }
        actions={
          selectedId ? (
            <Link
              href="/patient/billing"
              className="print:hidden text-sm font-semibold text-accent-ink"
            >
              All bills and receipts
            </Link>
          ) : undefined
        }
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
      ) : loadError ? (
        <SectionCard>
          <p role="status" className="text-sm text-ink-2">
            Your bills and receipts are temporarily unavailable.
          </p>
          <RetryPatientLoad />
        </SectionCard>
      ) : invoices.length === 0 ? (
        <SectionCard>
          <EmptyState
            icon={<Receipt className="h-5 w-5" aria-hidden="true" />}
            title={
              selectedId ? "Invoice unavailable" : "No invoices issued yet"
            }
            description={
              selectedId
                ? "Return to your bills to choose an available invoice."
                : "Bills from participating facilities appear here when issued."
            }
          />
        </SectionCard>
      ) : !selectedId ? (
        <div className="space-y-5">
          {groups
            .filter((group) => group.rows.length > 0)
            .map((group) => (
              <SectionCard key={group.name} title={group.name}>
                <ul className="divide-y divide-line">
                  {group.rows.map((inv) => {
                    const owing = Math.max(
                      0,
                      Number(inv.total) - Number(inv.amount_paid),
                    );
                    return (
                      <li key={inv.id} className="py-3 first:pt-0 last:pb-0">
                        <Link
                          className="flex flex-wrap justify-between gap-3 rounded-[var(--radius-sm)] p-1 hover:bg-hover"
                          href={`/patient/billing?invoice=${encodeURIComponent(inv.id)}`}
                        >
                          <div>
                            <p className="font-semibold text-accent-ink">
                              Invoice {inv.number}
                            </p>
                            <p className="mt-1 text-sm text-ink-2">
                              {facilityNames.get(inv.organization_id) ??
                                "Facility unavailable"}{" "}
                              ·{" "}
                              {formatShortDate(inv.issued_at ?? inv.created_at)}
                            </p>
                          </div>
                          <div>
                            <StatusBadge status={inv.status} />
                            <p className="mt-1 text-sm font-semibold tabular-nums">
                              {formatMoney(
                                group.name === "Balance due"
                                  ? owing
                                  : Number(inv.total),
                                inv.currency,
                              )}{" "}
                              {group.name === "Balance due" ? "due" : "total"}
                            </p>
                          </div>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </SectionCard>
            ))}
        </div>
      ) : (
        <MotionEnter>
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
                  description={`${facilityNames.get(inv.organization_id) ?? "Facility unavailable"} · Issued ${formatShortDate(inv.issued_at ?? inv.created_at)}`}
                  action={
                    <div className="flex items-center gap-2.5">
                      <StatusBadge status={inv.status} />
                      {!lineError && (
                        <PrintButton
                          label={
                            inv.status === "paid"
                              ? "Print receipt"
                              : "Print invoice"
                          }
                        />
                      )}
                    </div>
                  }
                >
                  {lineError && (
                    <Banner tone="warn">
                      Invoice items could not be loaded. Refresh to try again.
                    </Banner>
                  )}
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
                            <th
                              scope="col"
                              className="px-4 py-2 text-right font-semibold"
                            >
                              Qty
                            </th>
                            <th
                              scope="col"
                              className="px-4 py-2 text-right font-semibold"
                            >
                              Unit Price
                            </th>
                            <th
                              scope="col"
                              className="px-4 py-2 text-right font-semibold"
                            >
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
                        {inv.status === "void"
                          ? "Voided"
                          : formatMoney(balance, currency)}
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
