"use client";

export type GaugeTone = "tide" | "accent" | "success" | "warn" | "danger";

export type RadialSlaGaugeProps = {
  label: string;
  completed: number;
  pending: number;
  targetPct?: number;
  tone?: GaugeTone;
  unitLabel?: string;
  className?: string;
};

const TONE_CLASS: Record<GaugeTone, string> = {
  tide: "text-tide",
  accent: "text-accent-ink",
  success: "text-success",
  warn: "text-warn",
  danger: "text-danger",
};

export function RadialSlaGauge({
  label,
  completed,
  pending,
  targetPct,
  tone = "tide",
  unitLabel = "orders in window",
  className = "",
}: RadialSlaGaugeProps) {
  const total = Math.max(0, completed) + Math.max(0, pending);
  const pct = total > 0 ? Math.min(100, Math.round((completed / total) * 100)) : 0;
  const radius = 34;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - pct / 100);

  const clampedTarget =
    typeof targetPct === "number" && Number.isFinite(targetPct)
      ? Math.max(0, Math.min(100, targetPct))
      : null;

  // Compute SLA threshold tick on circle circumference (starting at 12 o'clock after -rotate-90)
  const targetAngleRad =
    clampedTarget !== null ? (clampedTarget / 100) * 2 * Math.PI : null;
  const tickInnerR = radius - 6;
  const tickOuterR = radius + 6;
  const tickCoords =
    targetAngleRad !== null
      ? {
          x1: 44 + tickInnerR * Math.cos(targetAngleRad),
          y1: 44 + tickInnerR * Math.sin(targetAngleRad),
          x2: 44 + tickOuterR * Math.cos(targetAngleRad),
          y2: 44 + tickOuterR * Math.sin(targetAngleRad),
        }
      : null;

  const toneClass = TONE_CLASS[tone];

  return (
    <div className={`flex items-center gap-4 ${className}`.trim()}>
      <div className="relative h-20 w-20 shrink-0">
        <svg
          viewBox="0 0 88 88"
          className="h-full w-full -rotate-90"
          role="img"
          aria-label={`${label}: ${pct}% (${completed} completed, ${pending} pending${
            clampedTarget !== null ? `, target ${clampedTarget}%` : ""
          })`}
        >
          <desc>{`${label}: ${pct}% (${completed} of ${total})`}</desc>
          <circle
            cx="44"
            cy="44"
            r={radius}
            fill="none"
            strokeWidth="8"
            className="stroke-current text-line-strong"
          />
          <circle
            cx="44"
            cy="44"
            r={radius}
            fill="none"
            strokeWidth="8"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            className={`stroke-current transition-[stroke-dashoffset] duration-500 ease-[var(--ease-out-expo)] ${toneClass}`}
          />
          {tickCoords && (
            <line
              x1={tickCoords.x1}
              y1={tickCoords.y1}
              x2={tickCoords.x2}
              y2={tickCoords.y2}
              strokeWidth="2"
              strokeLinecap="round"
              className="stroke-current text-ink"
            />
          )}
        </svg>
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <span className="font-mono text-sm font-semibold text-ink tabular-nums">
            {pct}%
          </span>
        </div>
      </div>
      <div className="min-w-0 flex-1 space-y-1">
        <p className="text-sm font-semibold text-ink">{label}</p>
        <p className="font-mono text-xs text-ink-2 tabular-nums">
          {completed} completed · {pending} pending
        </p>
        <p className="text-xs text-ink-3 tabular-nums">
          {total > 0 ? `${total} total ${unitLabel}` : `No ${unitLabel}`}
          {clampedTarget !== null ? ` · SLA ${clampedTarget}%` : ""}
        </p>
      </div>
    </div>
  );
}
