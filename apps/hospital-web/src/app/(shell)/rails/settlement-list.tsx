import { formatMoney } from "@/lib/money.mjs";

type SettlementRow = {
  id: string;
  period: string;
  reference: string;
  count: number;
  net: number;
  gross: number;
  fee: number;
  adjustment?: number;
  status: { label: string; badgeClass: string };
};

function SettlementStatus({ status }: { status: SettlementRow["status"] }) {
  return (
    <span className={`inline-flex rounded-[var(--radius-sm)] border px-2 py-1 text-xs font-medium ${status.badgeClass}`}>
      {status.label}
    </span>
  );
}

export function SettlementList({ label, rows }: { label: string; rows: SettlementRow[] }) {
  const hasAdjustment = rows.some((row) => row.adjustment !== undefined && row.adjustment !== 0);
  const columns = ["Period", "Reference", "Payments", "Collected", "Platform fee"];
  if (hasAdjustment) columns.push("Rounding adjustment");
  columns.push("Net payout", "Status");

  return (
    <>
      <div role="region" aria-label={label} tabIndex={0} className="hidden overflow-x-auto md:block print:block print:overflow-visible">
        <table aria-label={label} className="w-full text-left text-sm tabular-nums print:text-xs">
          <thead className="border-b border-line bg-band text-xs text-ink-3">
            <tr>{columns.map((column) => <th key={column} scope="col" className="px-3 py-2 print:px-1">{column}</th>)}</tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map((row) => (
              <tr key={row.id}>
                <th scope="row" className="px-3 py-3 text-left font-medium print:px-1">{row.period}</th>
                <td className="break-words px-3 py-3 font-mono text-xs print:px-1">{row.reference}</td>
                <td className="px-3 py-3 print:px-1">{row.count}</td>
                <td className="px-3 py-3 print:px-1">{formatMoney(row.gross, "PKR")}</td>
                <td className="px-3 py-3 print:px-1">{formatMoney(row.fee, "PKR")}</td>
                {hasAdjustment && <td className="px-3 py-3 print:px-1">{formatMoney(row.adjustment ?? 0, "PKR")}</td>}
                <td className="px-3 py-3 font-semibold print:px-1">{formatMoney(row.net, "PKR")}</td>
                <td className="px-3 py-3 print:px-1"><SettlementStatus status={row.status} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul aria-label={label} className="divide-y divide-line md:hidden print:hidden">
        {rows.map((row) => (
          <li key={row.id}>
            <details className="p-4">
              <summary className="cursor-pointer rounded-[var(--radius-sm)] text-sm">
                <span className="font-medium tabular-nums">{row.period}</span>
                <span className="mt-1 flex flex-wrap items-center gap-2">
                  <span className="font-semibold tabular-nums">Net payout {formatMoney(row.net, "PKR")}</span>
                  <SettlementStatus status={row.status} />
                </span>
              </summary>
              <dl className="mt-3 grid grid-cols-2 gap-3 border-t border-line pt-3 text-sm tabular-nums">
                <div><dt className="text-xs text-ink-3">Reference</dt><dd className="break-words font-mono">{row.reference}</dd></div>
                <div><dt className="text-xs text-ink-3">Payments</dt><dd>{row.count}</dd></div>
                <div><dt className="text-xs text-ink-3">Collected</dt><dd>{formatMoney(row.gross, "PKR")}</dd></div>
                <div><dt className="text-xs text-ink-3">Platform fee</dt><dd>{formatMoney(row.fee, "PKR")}</dd></div>
                {hasAdjustment && <div><dt className="text-xs text-ink-3">Rounding adjustment</dt><dd>{formatMoney(row.adjustment ?? 0, "PKR")}</dd></div>}
              </dl>
            </details>
          </li>
        ))}
      </ul>
    </>
  );
}
