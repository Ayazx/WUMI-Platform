"use client";

import { useState } from "react";
import Link from "next/link";
import { GroupedBarChart, type GroupedBarDatum, type GroupedBarSeries } from "@/components/charts";

const periods = [7, 14, 30, 90] as const;

export function WorkspaceAnalyticsPulse({
  title, description, ariaLabel, dashboardHref, data, series, endDay,
}: {
  title: string;
  description: string;
  ariaLabel: string;
  dashboardHref: string;
  data: GroupedBarDatum[];
  series: GroupedBarSeries[];
  endDay?: number;
}) {
  const [days, setDays] = useState<(typeof periods)[number]>(14);
  const lastDay = endDay ?? data.reduce((last, row) => {
    const date = Date.parse(String(row.sublabel ?? "") + "T00:00:00Z");
    return Number.isFinite(date) ? Math.max(date, last) : last;
  }, 0);
  const start = lastDay - (days - 1) * 86_400_000;
  const visible = data.filter((row) => {
    const day = Date.parse(String(row.sublabel ?? "") + "T00:00:00Z");
    return day >= start && day <= lastDay;
  });

  return (
    <section aria-label={title} className="my-6 rounded-[var(--radius-md)] border border-line bg-raised">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-4 py-4 sm:px-5">
        <div>
          <h2 className="text-base font-semibold text-ink">{title}</h2>
          <p className="mt-1 text-xs text-ink-3">{description}</p>
        </div>
        <div role="group" aria-label="Date range" className="flex flex-wrap gap-1">
          {periods.map((period) => (
            <button
              key={period}
              type="button"
              aria-pressed={days === period}
              onClick={() => setDays(period)}
              className={`rounded-[var(--radius-sm)] px-2.5 py-2 text-xs font-medium tabular-nums ${days === period ? "bg-accent text-accent-fg" : "bg-sunken text-ink-2 hover:bg-hover"}`}
            >
              {period} days
            </button>
          ))}
        </div>
      </div>
      <div className="min-w-0 px-4 py-4 sm:px-5">
        {visible.length > 0 ? (
          <GroupedBarChart ariaLabel={`${ariaLabel} over the last ${days} days`} data={visible} series={series} height={185} />
        ) : (
          <p role="status" className="text-sm text-ink-3">No measurements available for this period.</p>
        )}
        {visible.length > 0 && (
          <details className="mt-3 text-xs">
            <summary className="w-fit cursor-pointer rounded-sm py-2 font-medium text-ink-2">View daily figures</summary>
            <div tabIndex={0} role="region" aria-label="Daily activity figures" className="max-h-64 overflow-auto">
              <table className="w-full text-left tabular-nums">
                <thead><tr>
                  <th scope="col" className="p-2">Date</th>
                  {series.map((item) => <th scope="col" key={item.key} className="p-2">{item.label}</th>)}
                </tr></thead>
                <tbody>
                  {visible.map((row) => (
                    <tr className="border-t border-line" key={String(row.sublabel ?? row.label)}>
                      <th scope="row" className="p-2 font-normal text-ink-2">{row.sublabel ?? row.label}</th>
                      {series.map((item) => <td key={item.key} className="p-2">{row.values[item.key]}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        )}
        <Link href={`${dashboardHref}${dashboardHref.includes("?") ? "&" : "?"}days=${days}`} className="mt-3 inline-block py-1 text-xs font-medium text-accent-ink hover:underline">View full analytics</Link>
      </div>
    </section>
  );
}
