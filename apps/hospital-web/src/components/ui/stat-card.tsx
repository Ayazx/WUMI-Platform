import Link from "next/link";

export type StatItem = {
  label: string;
  value: string | number;
  detail?: string;
  href?: string;
  tone?: "default" | "accent" | "warn" | "danger";
};

const TONE_BORDER: Record<NonNullable<StatItem["tone"]>, string> = {
  default: "border-line",
  accent: "border-line border-t-2 border-t-accent-ink",
  warn: "border-line border-t-2 border-t-warn",
  danger: "border-line border-t-2 border-t-danger",
};

export function StatGrid({ items }: { items: readonly StatItem[] }) {
  return (
    <div className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {items.map((item) => {
        const tone = item.tone ?? "default";
        const body = (
          <>
            <p className="text-xs font-medium text-ink-3">{item.label}</p>
            {/* Sized to the card (D128): "PKR 20,000.00" wrapped at 1440px in a four-up row. */}
            <p className="mt-2 font-mono text-[clamp(1.25rem,10cqi,1.875rem)] font-semibold tracking-tight text-ink tabular-nums">
              {item.value}
            </p>
            {item.detail && (
              <p className="mt-1.5 text-xs text-ink-4">{item.detail}</p>
            )}
          </>
        );
        const cls = `@container rounded-[var(--radius-md)] border bg-raised p-5 shadow-[var(--lift-sm)] transition-colors ${TONE_BORDER[tone]} ${
          item.href ? "hover:border-line-strong hover:bg-hover" : ""
        }`;
        return item.href ? (
          <Link key={item.label} href={item.href} className={cls}>
            {body}
          </Link>
        ) : (
          <div key={item.label} className={cls}>
            {body}
          </div>
        );
      })}
    </div>
  );
}
