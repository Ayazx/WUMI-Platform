"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Download } from "lucide-react";
import { PrintButton } from "@/components/print-button";
import { useHydrated } from "@/lib/use-hydrated";

export type ReconciliationStatus = "settled" | "reconciled" | "pending_review";

export type SettlementBatch = {
  batchId: string;
  date: string;
  entryCount: number;
  gross: number;
  railsFee: number;
  netPayout: number;
  reconciliationStatus: ReconciliationStatus;
};

export type LedgerEntryRow = {
  id: string;
  kind: string;
  base_amount: number;
  fee_amount: number;
  status: string;
  invoice_number: string | null;
  accrued_at: string;
};

type RailsSettlementControlsProps = {
  facilityName?: string;
  rate?: number;
  batches?: SettlementBatch[];
  entries: LedgerEntryRow[];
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

function buildSettlementCsv(entries: LedgerEntryRow[]): string {
  const lines: string[] = [
    csvRow([
      "Batch ID",
      "Settlement Date",
      "Accrued At",
      "Invoice Number",
      "Gross PKR",
      "Rails Fee PKR",
      "Net Payout PKR",
      "Status",
    ]),
    ...entries.map((e) => {
      const day = e.accrued_at.slice(0, 10);
      const base = Number(e.base_amount);
      const fee = Number(e.fee_amount);
      return csvRow([
        `STL-${day}`,
        day,
        e.accrued_at,
        e.invoice_number ?? "",
        formatPkrNumber(base),
        formatPkrNumber(fee),
        formatPkrNumber(base - fee),
        e.status,
      ]);
    }),
  ];

  return `${lines.join("\r\n")}\r\n`;
}

export function RailsSettlementControls({
  entries,
}: RailsSettlementControlsProps) {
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
    const csv = buildSettlementCsv(entries);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `wumi-rails-settlement-${today}.csv`;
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
