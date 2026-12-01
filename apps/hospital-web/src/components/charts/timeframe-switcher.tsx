import Link from "next/link";

export type TimeframeOption = {
  days: number;
  label: string;
};

export type TimeframeSwitcherProps = {
  activeDays: number;
  basePath: string;
  options?: readonly TimeframeOption[];
  extraParams?: Record<string, string | undefined>;
  className?: string;
};

const DEFAULT_OPTIONS: readonly TimeframeOption[] = [
  { days: 7, label: "7D" },
  { days: 14, label: "14D" },
  { days: 30, label: "30D" },
  { days: 90, label: "90D" },
];

export function TimeframeSwitcher({
  activeDays,
  basePath,
  options = DEFAULT_OPTIONS,
  extraParams,
  className = "",
}: TimeframeSwitcherProps) {
  return (
    <div
      role="group"
      aria-label="Analytics timeframe"
      className={`inline-flex items-center gap-0.5 rounded-[var(--radius-sm)] border border-line-strong bg-sunken p-0.5 ${className}`.trim()}
    >
      {options.map((opt) => {
        const isActive = opt.days === activeDays;
        const params = new URLSearchParams();
        if (extraParams) {
          for (const [k, v] of Object.entries(extraParams)) {
            if (v) params.set(k, v);
          }
        }
        params.set("days", String(opt.days));
        return (
          <Link
            key={opt.days}
            href={`${basePath}?${params.toString()}`}
            aria-current={isActive ? "page" : undefined}
            className={`rounded-[var(--radius-sm)] px-2.5 py-1 font-mono text-[11px] font-semibold transition-colors duration-150 ${
              isActive
                ? "bg-accent text-accent-fg shadow-[var(--lift-sm)]"
                : "text-ink-2 hover:bg-hover hover:text-ink"
            }`}
          >
            {opt.label}
          </Link>
        );
      })}
    </div>
  );
}
