"use client";

import { useId, useMemo, useState } from "react";

export type ChartTone = "tide" | "accent" | "success" | "warn" | "danger" | "ink";

export type AreaLinePoint = {
  label: string;
  sublabel?: string;
  value: number | null;
};

export type AreaLineSeries = {
  id: string;
  label: string;
  tone?: ChartTone;
  dashed?: boolean;
  fill?: boolean;
  unit?: string;
  points: AreaLinePoint[];
};

export type ReferenceBand = {
  low: number;
  high: number;
  label?: string;
  tone?: ChartTone;
};

export type AreaLineChartProps = {
  ariaLabel: string;
  series: AreaLineSeries[];
  referenceBand?: ReferenceBand;
  unit?: string;
  height?: number;
  emptyLabel?: string;
  formatValue?: (value: number) => string;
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
  if (Math.abs(value) >= 1000) {
    return new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 }).format(value);
  }
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

type Coord = { x: number; y: number };

/** Fritsch-Carlson monotone cubic Bezier spline so curves never overshoot clinical ranges. */
function buildMonotonePath(coords: Coord[]): string {
  if (coords.length === 0) return "";
  if (coords.length === 1) return `M ${coords[0].x.toFixed(2)} ${coords[0].y.toFixed(2)}`;
  if (coords.length === 2) {
    return `M ${coords[0].x.toFixed(2)} ${coords[0].y.toFixed(2)} L ${coords[1].x.toFixed(2)} ${coords[1].y.toFixed(2)}`;
  }

  const n = coords.length;
  const dx: number[] = [];
  const dy: number[] = [];
  const m: number[] = [];

  for (let i = 0; i < n - 1; i++) {
    const dxi = coords[i + 1].x - coords[i].x || 1;
    const dyi = coords[i + 1].y - coords[i].y;
    dx.push(dxi);
    dy.push(dyi);
    m.push(dyi / dxi);
  }

  const tangents: number[] = new Array(n).fill(0);
  tangents[0] = m[0];
  tangents[n - 1] = m[n - 2];

  for (let i = 1; i < n - 1; i++) {
    if (m[i - 1] * m[i] <= 0) {
      tangents[i] = 0;
    } else {
      const w1 = 2 * dx[i] + dx[i - 1];
      const w2 = dx[i] + 2 * dx[i - 1];
      tangents[i] = (w1 + w2) / (w1 / m[i - 1] + w2 / m[i]);
    }
  }

  let d = `M ${coords[0].x.toFixed(2)} ${coords[0].y.toFixed(2)}`;
  for (let i = 0; i < n - 1; i++) {
    const seg = dx[i] / 3;
    const c1x = coords[i].x + seg;
    const c1y = coords[i].y + tangents[i] * seg;
    const c2x = coords[i + 1].x - seg;
    const c2y = coords[i + 1].y - tangents[i + 1] * seg;
    d += ` C ${c1x.toFixed(2)} ${c1y.toFixed(2)}, ${c2x.toFixed(2)} ${c2y.toFixed(2)}, ${coords[i + 1].x.toFixed(2)} ${coords[i + 1].y.toFixed(2)}`;
  }
  return d;
}

/**
 * Multi-series smooth SVG area/line chart with optional clinical reference band,
 * animated path draw (`outExpo`), pointer crosshair, and keyboard-focusable tooltip.
 */
export function AreaLineChart({
  ariaLabel,
  series,
  referenceBand,
  unit,
  height = 220,
  emptyLabel = "No readings in this window.",
  formatValue = defaultFormat,
  showLegend = true,
  className = "",
}: AreaLineChartProps) {
  const uid = useId().replace(/:/g, "");
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  const viewW = 640;
  const viewH = Math.max(140, height);
  const pad = { top: 18, right: 16, bottom: 28, left: 48 };
  const plotW = viewW - pad.left - pad.right;
  const plotH = viewH - pad.top - pad.bottom;

  const pointCount = useMemo(
    () => series.reduce((max, s) => Math.max(max, s.points.length), 0),
    [series],
  );

  const numericValues = useMemo(() => {
    const vals: number[] = [];
    for (const s of series) {
      for (const p of s.points) {
        if (typeof p.value === "number" && Number.isFinite(p.value)) vals.push(p.value);
      }
    }
    if (referenceBand) {
      vals.push(referenceBand.low, referenceBand.high);
    }
    return vals;
  }, [series, referenceBand]);

  const { minVal, maxVal, ticks } = useMemo(() => {
    if (numericValues.length === 0) {
      return { minVal: 0, maxVal: 100, ticks: [0, 50, 100] };
    }
    let min = Math.min(...numericValues);
    let max = Math.max(...numericValues);
    if (min === max) {
      const delta = Math.abs(min) * 0.15 || 10;
      min -= delta;
      max += delta;
    } else {
      const margin = (max - min) * 0.12;
      min = min >= 0 ? Math.max(0, min - margin) : min - margin;
      max += margin;
    }
    const mid = (min + max) / 2;
    return { minVal: min, maxVal: max, ticks: [min, mid, max] };
  }, [numericValues]);

  if (pointCount === 0 || numericValues.length === 0) {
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

  const span = maxVal - minVal || 1;
  const xFor = (idx: number) =>
    pointCount <= 1 ? pad.left + plotW / 2 : pad.left + (idx / (pointCount - 1)) * plotW;
  const yFor = (val: number) => pad.top + (1 - (val - minVal) / span) * plotH;

  const labels = series[0]?.points.map((p) => p.label) ?? [];
  const sublabels = series[0]?.points.map((p) => p.sublabel) ?? [];
  const xLabelStep = pointCount <= 7 ? 1 : Math.ceil(pointCount / 6);

  const safeActive =
    activeIndex != null && activeIndex >= 0 && activeIndex < pointCount ? activeIndex : null;

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (pointCount === 0) return;
    if (event.key === "ArrowRight") {
      event.preventDefault();
      setActiveIndex((prev) => (prev == null ? 0 : Math.min(pointCount - 1, prev + 1)));
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      setActiveIndex((prev) => (prev == null ? pointCount - 1 : Math.max(0, prev - 1)));
    } else if (event.key === "Home") {
      event.preventDefault();
      setActiveIndex(0);
    } else if (event.key === "End") {
      event.preventDefault();
      setActiveIndex(pointCount - 1);
    } else if (event.key === "Escape") {
      setActiveIndex(null);
    }
  };

  const tooltipLeftPct =
    safeActive != null ? ((xFor(safeActive) / viewW) * 100) : 0;
  const alignRight = tooltipLeftPct > 65;

  const activeSummary =
    safeActive != null
      ? `${labels[safeActive] ?? ""}: ${series
          .map((s) => {
            const v = s.points[safeActive]?.value;
            const u = s.unit ?? unit ?? "";
            return v != null ? `${s.label} ${formatValue(v)}${u ? ` ${u}` : ""}` : `${s.label} none`;
          })
          .join(", ")}`
      : "";

  return (
    <div className={`w-full ${className}`.trim()}>
      {showLegend && series.length > 0 && (
        <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-ink-2">
          {series.map((s) => {
            const color = TONE_VAR[s.tone ?? "tide"];
            return (
              <span key={s.id} className="inline-flex items-center gap-1.5">
                <span
                  className="inline-block h-2 w-2 rounded-full"
                  style={{ backgroundColor: color }}
                  aria-hidden="true"
                />
                <span>{s.label}</span>
              </span>
            );
          })}
          {referenceBand && (
            <span className="inline-flex items-center gap-1.5 text-ink-3">
              <span
                className="inline-block h-2 w-3 rounded-[2px] border border-dashed"
                style={{
                  borderColor: TONE_VAR[referenceBand.tone ?? "success"],
                  backgroundColor: "var(--success-surface)",
                }}
                aria-hidden="true"
              />
              <span>
                {referenceBand.label ??
                  `Target ${formatValue(referenceBand.low)}–${formatValue(referenceBand.high)}${unit ? ` ${unit}` : ""}`}
              </span>
            </span>
          )}
        </div>
      )}

      <div
        className="relative select-none rounded-[var(--radius-sm)] focus-visible:outline-2 focus-visible:outline-offset-2"
        tabIndex={0}
        role="region"
        aria-label={`${ariaLabel}. Use left and right arrow keys to inspect data points.`}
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
          <defs>
            {series.map((s) => {
              const color = TONE_VAR[s.tone ?? "tide"];
              return (
                <linearGradient
                  key={s.id}
                  id={`area-${uid}-${s.id}`}
                  x1="0"
                  y1="0"
                  x2="0"
                  y2="1"
                >
                  <stop offset="0%" stopColor={color} stopOpacity="0.24" />
                  <stop offset="100%" stopColor={color} stopOpacity="0.01" />
                </linearGradient>
              );
            })}
          </defs>

          {/* Reference clinical range band */}
          {referenceBand && (
            <g aria-hidden="true">
              <rect
                x={pad.left}
                y={yFor(referenceBand.high)}
                width={plotW}
                height={Math.max(2, yFor(referenceBand.low) - yFor(referenceBand.high))}
                fill={TONE_VAR[referenceBand.tone ?? "success"]}
                fillOpacity="0.10"
              />
              <line
                x1={pad.left}
                x2={pad.left + plotW}
                y1={yFor(referenceBand.high)}
                y2={yFor(referenceBand.high)}
                stroke={TONE_VAR[referenceBand.tone ?? "success"]}
                strokeOpacity="0.45"
                strokeDasharray="4 4"
                strokeWidth="1"
              />
              <line
                x1={pad.left}
                x2={pad.left + plotW}
                y1={yFor(referenceBand.low)}
                y2={yFor(referenceBand.low)}
                stroke={TONE_VAR[referenceBand.tone ?? "success"]}
                strokeOpacity="0.45"
                strokeDasharray="4 4"
                strokeWidth="1"
              />
            </g>
          )}

          {/* Horizontal gridlines + Y ticks */}
          {ticks.map((tick, i) => {
            const y = yFor(tick);
            return (
              <g key={i} aria-hidden="true">
                <line
                  x1={pad.left}
                  x2={pad.left + plotW}
                  y1={y}
                  y2={y}
                  stroke="var(--border)"
                  strokeDasharray={i === 0 ? undefined : "3 3"}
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
                  {formatValue(tick)}
                </text>
              </g>
            );
          })}

          {/* X-axis labels */}
          {labels.map((label, idx) => {
            const isEdge = idx === 0 || idx === pointCount - 1;
            if (!isEdge && idx % xLabelStep !== 0) return null;
            return (
              <text
                key={`${label}-${idx}`}
                x={xFor(idx)}
                y={viewH - 6}
                textAnchor={idx === 0 ? "start" : idx === pointCount - 1 ? "end" : "middle"}
                fill="var(--text-muted)"
                fontSize="11"
                fontFamily="var(--font-geist-mono), monospace"
              >
                {label}
              </text>
            );
          })}

          {/* Series paths */}
          {series.map((s) => {
            const color = TONE_VAR[s.tone ?? "tide"];
            const segments: Coord[][] = [];
            let current: Coord[] = [];

            s.points.forEach((pt, idx) => {
              if (typeof pt.value === "number" && Number.isFinite(pt.value)) {
                current.push({ x: xFor(idx), y: yFor(pt.value) });
              } else if (current.length > 0) {
                segments.push(current);
                current = [];
              }
            });
            if (current.length > 0) segments.push(current);

            const baselineY = pad.top + plotH;

            return (
              <g key={s.id}>
                {segments.map((seg, segIdx) => {
                  const lineD = buildMonotonePath(seg);
                  const shouldFill = s.fill !== false && !s.dashed && seg.length >= 2;
                  const areaD = shouldFill
                    ? `${lineD} L ${seg[seg.length - 1].x.toFixed(2)} ${baselineY.toFixed(2)} L ${seg[0].x.toFixed(2)} ${baselineY.toFixed(2)} Z`
                    : null;

                  return (
                    <g key={segIdx}>
                      {areaD && <path d={areaD} fill={`url(#area-${uid}-${s.id})`} />}
                      {seg.length >= 2 ? (
                        <path
                          d={lineD}
                          fill="none"
                          stroke={color}
                          strokeWidth="2.25"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeDasharray={s.dashed ? "5 4" : "1000"}
                          pathLength={s.dashed ? undefined : 1000}
                          className={s.dashed ? undefined : "wumi-line-draw"}
                        />
                      ) : (
                        <circle cx={seg[0].x} cy={seg[0].y} r="3.5" fill={color} />
                      )}
                    </g>
                  );
                })}
              </g>
            );
          })}

          {/* Active crosshair & point markers */}
          {safeActive != null && (
            <g aria-hidden="true">
              <line
                x1={xFor(safeActive)}
                x2={xFor(safeActive)}
                y1={pad.top}
                y2={pad.top + plotH}
                stroke="var(--border-strong)"
                strokeDasharray="3 3"
                strokeWidth="1"
              />
              {series.map((s) => {
                const v = s.points[safeActive]?.value;
                if (typeof v !== "number" || !Number.isFinite(v)) return null;
                const color = TONE_VAR[s.tone ?? "tide"];
                const cx = xFor(safeActive);
                const cy = yFor(v);
                return (
                  <g key={s.id}>
                    <circle cx={cx} cy={cy} r="7" fill={color} fillOpacity="0.20" />
                    <circle
                      cx={cx}
                      cy={cy}
                      r="3.75"
                      fill="var(--surface-raised)"
                      stroke={color}
                      strokeWidth="2.25"
                    />
                  </g>
                );
              })}
            </g>
          )}

          {/* Invisible pointer hit bands */}
          {Array.from({ length: pointCount }, (_, idx) => {
            const xCenter = xFor(idx);
            const colW = pointCount <= 1 ? plotW : plotW / (pointCount - 1);
            const rx = Math.max(pad.left, xCenter - colW / 2);
            const rw = Math.min(pad.left + plotW, xCenter + colW / 2) - rx;
            return (
              <rect
                key={idx}
                x={rx}
                y={pad.top}
                width={Math.max(4, rw)}
                height={plotH}
                fill="transparent"
                onMouseEnter={() => setActiveIndex(idx)}
                onClick={() => setActiveIndex(idx)}
              />
            );
          })}
        </svg>

        {/* Interactive tooltip popover */}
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
              <span>{labels[safeActive]}</span>
              {sublabels[safeActive] && <span>{sublabels[safeActive]}</span>}
            </div>
            <ul className="space-y-1">
              {series.map((s) => {
                const v = s.points[safeActive]?.value;
                const color = TONE_VAR[s.tone ?? "tide"];
                const u = s.unit ?? unit;
                return (
                  <li key={s.id} className="flex items-center justify-between gap-3">
                    <span className="inline-flex items-center gap-1.5 text-ink-2">
                      <span
                        className="inline-block h-2 w-2 rounded-full"
                        style={{ backgroundColor: color }}
                        aria-hidden="true"
                      />
                      <span>{s.label}</span>
                    </span>
                    <span className="font-mono font-semibold tabular-nums text-ink">
                      {v != null ? `${formatValue(v)}${u ? ` ${u}` : ""}` : "—"}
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
