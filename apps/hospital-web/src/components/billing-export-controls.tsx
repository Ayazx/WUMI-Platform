"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Download } from "lucide-react";
import { PrintButton } from "@/components/print-button";
import { useHydrated } from "@/lib/use-hydrated";

export type BillingInvoiceExportRow = {
  number: string;
  status: string;
  created_at: string;
  total: number;
  amount_paid: number;
  currency: string;
};

type BillingExportControlsProps = {
  invoices: BillingInvoiceExportRow[];
};

function csvCell(value: string | number): string {
  const str = String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function csvRow(cells: readonly (string | number)[]): string {
  return cells.map(csvCell).join(",");
}

function formatPkrNumber(value: number): string {
  const n = Number(value);
  return Number.isFinite(n) ? n.toFixed(2) : "0.00";
}

function buildBillingCsv(invoices: BillingInvoiceExportRow[]): string {
  const lines: string[] = [
    csvRow([
      "Invoice Number",
      "Status",
      "Created At",
      "Total PKR",
      "Paid PKR",
      "Balance PKR",
    ]),
    ...invoices.map((inv) => {
      const total = Number(inv.total);
      const paid = Number(inv.amount_paid);
      const balance = total - paid;
      return csvRow([
        inv.number,
        inv.status,
        inv.created_at,
        formatPkrNumber(total),
        formatPkrNumber(paid),
        formatPkrNumber(balance),
      ]);
    }),
  ];
  return `${lines.join("\r\n")}\r\n`;
}

export function BillingExportControls({ invoices }: BillingExportControlsProps) {
  const hydrated = useHydrated();
  const [exported, setExported] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  function handleExportCsv() {
    const today = new Date().toISOString().slice(0, 10);
    const csv = buildBillingCsv(invoices);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `wumi-billing-summary-${today}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    setExported(true);
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      setExported(false);
    }, 2200);
  }

  return (
    <div className="print:hidden inline-flex flex-wrap items-center gap-2">
      <button
        type="button"
        disabled={!hydrated}
        onClick={handleExportCsv}
        className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-line-strong bg-raised px-3.5 py-2 text-xs font-semibold text-ink-2 transition-colors duration-150 hover:bg-hover hover:text-ink disabled:opacity-50"
      >
        {exported ? (
          <Check className="h-3.5 w-3.5 shrink-0 text-success" aria-hidden="true" />
        ) : (
          <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        )}
        <span>{exported ? "Exported" : "Export CSV"}</span>
      </button>
      <PrintButton
        label="Print statement"
        className="print:hidden inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-line-strong bg-raised px-3.5 py-2 text-xs font-semibold text-ink-2 transition-colors duration-150 hover:bg-hover hover:text-ink disabled:opacity-50"
      />
    </div>
  );
}
