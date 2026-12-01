"use client";

import { useMemo, useState } from "react";
import type { ChartTone } from "./area-line-chart";

export type GroupedBarSeries = {
  key: string;
  label: string;
  tone?: ChartTone;
  unit?: string;
};

export type GroupedBarDatum = {
  label: string;
  sublabel?: string;
  values: Record<string, number>;
};

export type GroupedBarChartProps = {
  ariaLabel: string;
  data: GroupedBarDatum[];
  series: GroupedBarSeries[];
  height?: number;
  unit?: string;
  emptyLabel?: string;
  formatValue?: (value: number, seriesKey: string) => string;
  showLegend?: boolean;
  className?: string;
};

const TONE_VAR: Record<ChartTone, string> = {
  tide: "var(--tide)",
  accent: "var(--accent-text)",
  success: "var(--success)",
  warn: "var(--warn)",
  danger: "var(--danger)",
  ink: "var(--text-secondary)",
};

function defaultFormat(value: number): string {
  return new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 }).format(value);
}

/**
 * Animated rising grouped bar chart (`outExpo`, 20ms stagger capped at 200ms)
 * with hover & keyboard focus breakdown tooltip.
 */
export function GroupedBarChart({
  ariaLabel,
  data,
  series,
  height = 220,
  unit,
  emptyLabel = "No activity recorded in this window.",
  formatValue = defaultFormat,
  showLegend = true,
  className = "",
}: GroupedBarChartProps) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  const viewW = 640;
  const viewH = Math.max(140, height);
  const pad = { top: 18, right: 14, bottom: 28, left: 48 };
  const plotW = viewW - pad.left - pad.right;
  const plotH = viewH - pad.top - pad.bottom;

  const { maxVal, ticks } = useMemo(() => {
    let max = 0;
    for (const row of data) {
      for (const s of series) {
        const v = row.values[s.key] ?? 0;
        if (Number.isFinite(v) && v > max) max = v;
      }
    }
    const niceMax = max <= 0 ? 4 : Math.ceil(max * 1.12);
    return { maxVal: niceMax, ticks: [0, Math.round(niceMax / 2), niceMax] };
  }, [data, series]);

  if (data.length === 0 || series.length === 0) {
    return (
      <div
        className={`flex items-center justify-center rounded-[var(--radius-md)] border border-line bg-sunken/60 px-4 text-sm text-ink-3 ${className}`.trim()}
        style={{ minHeight: `${height}px` }}
        role="status"
      >
        {emptyLabel}
      </div>
    );
  }

  const groupW = plotW / data.length;
  const innerGroupW = Math.min(groupW * 0.72, series.length * 26);
  const barGap = series.length > 1 ? 3 : 0;
  const barW = Math.max(4, (innerGroupW - barGap * (series.length - 1)) / series.length);
  const xLabelStep = data.length <= 8 ? 1 : Math.ceil(data.length / 7);

  const yFor = (val: number) => pad.top + (1 - Math.max(0, val) / maxVal) * plotH;
  const baselineY = pad.top + plotH;

  const safeActive =
    activeIndex != null && activeIndex >= 0 && activeIndex < data.length ? activeIndex : null;

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "ArrowRight") {
      event.preventDefault();
      setActiveIndex((prev) => (prev == null ? 0 : Math.min(data.length - 1, prev + 1)));
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      setActiveIndex((prev) => (prev == null ? data.length - 1 : Math.max(0, prev - 1)));
    } else if (event.key === "Home") {
      event.preventDefault();
      setActiveIndex(0);
    } else if (event.key === "End") {
      event.preventDefault();
      setActiveIndex(data.length - 1);
    } else if (event.key === "Escape") {
      setActiveIndex(null);
    }
  };

  const tooltipLeftPct =
    safeActive != null ? (((pad.left + (safeActive + 0.5) * groupW) / viewW) * 100) : 0;
  const alignRight = tooltipLeftPct > 62;

  const activeSummary =
    safeActive != null
      ? `${data[safeActive].label}: ${series
          .map((s) => {
            const v = data[safeActive].values[s.key] ?? 0;
            const u = s.unit ?? unit ?? "";
            return `${s.label} ${formatValue(v, s.key)}${u ? ` ${u}` : ""}`;
          })
          .join(", ")}`
      : "";

  return (
    <div className={`w-full ${className}`.trim()}>
      {showLegend && (
        <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-ink-2">
          {series.map((s) => (
            <span key={s.key} className="inline-flex items-center gap-1.5">
              <span
                className="inline-block h-2.5 w-2.5 rounded-[3px]"
                style={{ backgroundColor: TONE_VAR[s.tone ?? "tide"] }}
                aria-hidden="true"
              />
              <span>{s.label}</span>
            </span>
          ))}
        </div>
      )}

      <div
        className="relative select-none rounded-[var(--radius-sm)] focus-visible:outline-2 focus-visible:outline-offset-2"
        tabIndex={0}
        role="region"
        aria-label={`${ariaLabel}. Use left and right arrow keys to inspect bars.`}
        onKeyDown={handleKeyDown}
        onMouseLeave={() => setActiveIndex(null)}
        onBlur={() => setActiveIndex(null)}
      >
        <svg
          viewBox={`0 0 ${viewW} ${viewH}`}
          className="block h-auto w-full overflow-visible"
          role="img"
          aria-label={ariaLabel}
        >
          <desc>{ariaLabel}</desc>

          {/* Horizontal gridlines + Y ticks */}
          {ticks.map((tick, idx) => {
            const y = yFor(tick);
            return (
              <g key={idx} aria-hidden="true">
                <line
                  x1={pad.left}
                  x2={pad.left + plotW}
                  y1={y}
                  y2={y}
                  stroke="var(--border)"
                  strokeDasharray={idx === 0 ? undefined : "3 3"}
                  strokeWidth="1"
                />
                <text
                  x={pad.left - 8}
                  y={y + 4}
                  textAnchor="end"
                  fill="var(--text-muted)"
                  fontSize="11"
                  fontFamily="var(--font-geist-mono), monospace"
                >
                  {formatValue(tick, series[0].key)}
                </text>
              </g>
            );
          })}

          {/* Bar groups */}
          {data.map((row, idx) => {
            const groupCenterX = pad.left + (idx + 0.5) * groupW;
            const startX = groupCenterX - innerGroupW / 2;
            const isActive = safeActive === idx;
            const staggerMs = Math.min(200, idx * 20);

            return (
              <g
                key={`${row.label}-${idx}`}
                onMouseEnter={() => setActiveIndex(idx)}
                onClick={() => setActiveIndex(idx)}
              >
                {/* Hover/focus highlight column */}
                <rect
                  x={pad.left + idx * groupW}
                  y={pad.top}
                  width={groupW}
                  height={plotH}
                  rx={4}
                  fill="var(--surface-hover)"
                  fillOpacity={isActive ? 0.55 : 0}
                  style={{ transition: "fill-opacity 150ms var(--ease-standard)" }}
                />

                {series.map((s, sIdx) => {
                  const raw = row.values[s.key] ?? 0;
                  const val = Number.isFinite(raw) ? Math.max(0, raw) : 0;
                  const y = yFor(val);
                  const h = Math.max(val > 0 ? 2 : 0, baselineY - y);
                  const x = startX + sIdx * (barW + barGap);
                  const color = TONE_VAR[s.tone ?? "tide"];

                  return (
                    <rect
                      key={s.key}
                      x={x}
                      y={y}
                      width={barW}
                      height={h}
                      rx={Math.min(3, barW / 2)}
                      fill={color}
                      fillOpacity={safeActive == null || isActive ? 0.92 : 0.42}
                      className="wumi-bar-rise"
                      style={{
                        animationDelay: `${staggerMs}ms`,
                        transition: "fill-opacity 150ms var(--ease-standard)",
                      }}
                    />
                  );
                })}

                {(idx === 0 || idx === data.length - 1 || idx % xLabelStep === 0) && (
                  <text
                    x={groupCenterX}
                    y={viewH - 6}
                    textAnchor="middle"
                    fill={isActive ? "var(--text-primary)" : "var(--text-muted)"}
                    fontSize="11"
                    fontFamily="var(--font-geist-mono), monospace"
                  >
                    {row.label}
                  </text>
                )}
              </g>
            );
          })}
        </svg>

        {safeActive != null && (
          <div
            className="wumi-popover-in pointer-events-none absolute top-2 z-20 min-w-[152px] rounded-[var(--radius-sm)] border border-line-strong bg-raised/95 px-3 py-2 text-xs shadow-[var(--lift-md)] backdrop-blur-sm"
            style={
              alignRight
                ? { right: `${Math.max(2, 100 - tooltipLeftPct + 2)}%` }
                : { left: `${Math.min(72, Math.max(2, tooltipLeftPct + 2))}%` }
            }
          >
            <div className="mb-1 flex items-center justify-between gap-2 border-b border-line pb-1 font-mono text-[11px] font-medium text-ink-3">
              <span>{data[safeActive].label}</span>
              {data[safeActive].sublabel && <span>{data[safeActive].sublabel}</span>}
            </div>
            <ul className="space-y-1">
              {series.map((s) => {
                const v = data[safeActive].values[s.key] ?? 0;
                const u = s.unit ?? unit;
                return (
                  <li key={s.key} className="flex items-center justify-between gap-3">
                    <span className="inline-flex items-center gap-1.5 text-ink-2">
                      <span
                        className="inline-block h-2 w-2 rounded-[2px]"
                        style={{ backgroundColor: TONE_VAR[s.tone ?? "tide"] }}
                        aria-hidden="true"
                      />
                      <span>{s.label}</span>
                    </span>
                    <span className="font-mono font-semibold tabular-nums text-ink">
                      {formatValue(v, s.key)}
                      {u ? ` ${u}` : ""}
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        <span className="sr-only" aria-live="polite">
          {activeSummary}
        </span>
      </div>
    </div>
  );
}
