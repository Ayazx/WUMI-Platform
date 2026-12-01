"use client";

import { useMemo, useState } from "react";
import type { ChartTone } from "./area-line-chart";

export type DonutSlice = {
  id: string;
  label: string;
  value: number;
  tone?: ChartTone;
  detail?: string;
};

export type DonutBreakdownChartProps = {
  ariaLabel: string;
  slices: DonutSlice[];
  centerLabel?: string;
  centerValue?: string;
  size?: number;
  thickness?: number;
  emptyLabel?: string;
  formatValue?: (value: number) => string;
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

const DEFAULT_TONE_CYCLE: ChartTone[] = ["tide", "accent", "success", "warn", "danger", "ink"];

function defaultFormat(value: number): string {
  return new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 }).format(value);
}

/**
 * Crisp segmented ring chart with center KPI readout and interactive hover/focus legend.
 */
export function DonutBreakdownChart({
  ariaLabel,
  slices,
  centerLabel = "Total",
  centerValue,
  size = 164,
  thickness = 20,
  emptyLabel = "No breakdown data available.",
  formatValue = defaultFormat,
  className = "",
}: DonutBreakdownChartProps) {
  const [activeId, setActiveId] = useState<string | null>(null);

  const normalized = useMemo(() => {
    const valid = slices.filter((s) => Number.isFinite(s.value) && s.value > 0);
    const total = valid.reduce((sum, s) => sum + s.value, 0);

    const { segments } = valid.reduce<{
      cumulative: number;
      segments: Array<
        DonutSlice & {
          tone: ChartTone;
          share: number;
          start: number;
          pct: number;
        }
      >;
    }>(
      (acc, slice, idx) => {
        const share = total > 0 ? slice.value / total : 0;
        const start = acc.cumulative;
        const tone =
          slice.tone ?? DEFAULT_TONE_CYCLE[idx % DEFAULT_TONE_CYCLE.length];
        acc.segments.push({
          ...slice,
          tone,
          share,
          start,
          pct: Math.round(share * 100),
        });
        acc.cumulative += share;
        return acc;
      },
      { cumulative: 0, segments: [] },
    );

    return { segments, total };
  }, [slices]);

  if (normalized.total <= 0) {
    return (
      <div
        className={`flex items-center justify-center rounded-[var(--radius-md)] border border-line bg-sunken/60 px-4 py-8 text-sm text-ink-3 ${className}`.trim()}
        role="status"
      >
        {emptyLabel}
      </div>
    );
  }

  const radius = (size - thickness) / 2;
  const cx = size / 2;
  const cy = size / 2;
  const circumference = 2 * Math.PI * radius;
  const gapPx = normalized.segments.length > 1 ? 2.5 : 0;

  const activeSlice =
    activeId != null ? normalized.segments.find((s) => s.id === activeId) ?? null : null;

  const displayValue = activeSlice
    ? `${activeSlice.pct}%`
    : (centerValue ?? formatValue(normalized.total));
  const displayLabel = activeSlice ? activeSlice.label : centerLabel;

  return (
    <div className={`flex flex-col items-center gap-4 sm:flex-row sm:items-center ${className}`.trim()}>
      <div className="relative shrink-0" style={{ width: size, height: size }}>
        <svg
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          className="block -rotate-90"
          role="img"
          aria-label={ariaLabel}
        >
          <desc>{ariaLabel}</desc>
          <circle
            cx={cx}
            cy={cy}
            r={radius}
            fill="none"
            stroke="var(--border)"
            strokeWidth={thickness}
          />
          {normalized.segments.map((seg) => {
            const rawLen = seg.share * circumference;
            const segLen = Math.max(1.5, rawLen - gapPx);
            const dashOffset = -seg.start * circumference;
            const isActive = activeId === seg.id;
            const isDimmed = activeId != null && !isActive;

            return (
              <circle
                key={seg.id}
                cx={cx}
                cy={cy}
                r={radius}
                fill="none"
                stroke={TONE_VAR[seg.tone]}
                strokeWidth={isActive ? thickness + 3 : thickness}
                strokeDasharray={`${segLen.toFixed(2)} ${(circumference - segLen).toFixed(2)}`}
                strokeDashoffset={dashOffset.toFixed(2)}
                strokeOpacity={isDimmed ? 0.35 : 1}
                style={{
                  transition:
                    "stroke-width 180ms var(--ease-out-expo), stroke-opacity 150ms var(--ease-standard)",
                  cursor: "pointer",
                }}
                onMouseEnter={() => setActiveId(seg.id)}
                onMouseLeave={() => setActiveId(null)}
                onClick={() => setActiveId((prev) => (prev === seg.id ? null : seg.id))}
              />
            );
          })}
        </svg>

        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-4 text-center">
          <span className="font-mono text-lg font-semibold tracking-tight tabular-nums text-ink">
            {displayValue}
          </span>
          <span className="max-w-full truncate font-mono text-[10px] uppercase tracking-[0.12em] text-ink-3">
            {displayLabel}
          </span>
        </div>
      </div>

      <ul className="w-full min-w-0 flex-1 space-y-1.5" aria-label={`${ariaLabel} legend`}>
        {normalized.segments.map((seg) => {
          const isActive = activeId === seg.id;
          return (
            <li key={seg.id}>
              <button
                type="button"
                onMouseEnter={() => setActiveId(seg.id)}
                onMouseLeave={() => setActiveId(null)}
                onFocus={() => setActiveId(seg.id)}
                onBlur={() => setActiveId(null)}
                onClick={() => setActiveId((prev) => (prev === seg.id ? null : seg.id))}
                aria-pressed={isActive}
                className={`flex w-full items-center justify-between gap-2 rounded-[var(--radius-sm)] border px-2.5 py-1.5 text-left text-xs transition-colors ${
                  isActive
                    ? "border-line-strong bg-hover text-ink"
                    : "border-transparent bg-transparent text-ink-2 hover:bg-hover/60"
                }`}
              >
                <span className="flex min-w-0 items-center gap-2">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: TONE_VAR[seg.tone] }}
                    aria-hidden="true"
                  />
                  <span className="truncate font-medium">{seg.label}</span>
                  {seg.detail && (
                    <span className="hidden truncate font-mono text-[11px] text-ink-3 sm:inline">
                      {seg.detail}
                    </span>
                  )}
                </span>
                <span className="flex shrink-0 items-baseline gap-2 font-mono tabular-nums">
                  <span className="font-semibold text-ink">{formatValue(seg.value)}</span>
                  <span className="w-9 text-right text-[11px] text-ink-3">{seg.pct}%</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>

      <span className="sr-only" aria-live="polite">
        {activeSlice
          ? `${activeSlice.label}: ${formatValue(activeSlice.value)} (${activeSlice.pct}%)`
          : ""}
      </span>
    </div>
  );
}
