import Link from "next/link";
import type { ReactNode } from "react";
import { BarChart3 } from "lucide-react";
import {
  GroupedBarChart,
  type GroupedBarDatum,
  type GroupedBarSeries,
} from "@/components/charts";

const ROLE_LABELS: Record<string, string> = {
  nurse: "Nurse",
  doctor: "Doctor",
  lab_technician: "Lab Technician",
  lab_admin: "Lab Admin",
  pharmacist: "Pharmacist",
  clinic_admin: "Clinic Admin",
  hospital_admin: "Hospital Admin",
  super_admin: "Super Admin",
};

export function formatRoleLabel(role: string | null | undefined): string {
  if (!role) return "Staff";
  return (
    ROLE_LABELS[role] ??
    role
      .split("_")
      .map((part) => (part ? part[0].toUpperCase() + part.slice(1) : ""))
      .join(" ")
  );
}

export function formatToday(timezone: string | null | undefined): string {
  return new Date().toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: timezone || undefined,
  });
}

export function WorkspaceHeader({
  eyebrow,
  title,
  subtitle,
  email,
  role,
  aal,
  timezone,
  analyticsHref,
  analyticsLabel = "Open Analytics Dashboard",
}: {
  eyebrow: string;
  title: string;
  subtitle?: string;
  email?: string | null;
  role?: string | null;
  aal?: string | null;
  timezone?: string | null;
  analyticsHref?: string;
  analyticsLabel?: string;
}) {
  return (
    <header className="mb-8 border-b border-line pb-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <p className="font-mono text-[11px] font-medium uppercase tracking-[0.18em] text-accent-ink">
            {eyebrow}
          </p>
          <h1 className="mt-1.5 break-words text-2xl font-semibold tracking-tight text-ink sm:text-[1.75rem]">
            {title}
          </h1>
          {subtitle && (
            <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-ink-2">
              {subtitle}
            </p>
          )}
        </div>
        {analyticsHref && (
          <Link
            href={analyticsHref}
            className="inline-flex shrink-0 items-center gap-2 rounded-[var(--radius-sm)] border border-accent-ink/40 bg-accent-surface/50 px-3.5 py-2 text-xs font-semibold text-ink shadow-[var(--lift-sm)] transition-all duration-150 hover:border-accent-ink/70 hover:bg-accent-surface active:scale-[0.98]"
          >
            <BarChart3 className="h-3.5 w-3.5 text-accent-ink" aria-hidden="true" />
            <span>{analyticsLabel} →</span>
          </Link>
        )}
      </div>
      <p className="mt-3.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-ink-3">
        <span>{formatToday(timezone)}</span>
        {email && (
          <>
            <span aria-hidden="true" className="text-ink-3">
              ·
            </span>
            <span className="break-all font-mono text-[11px] text-ink-3">
              {email}
            </span>
          </>
        )}
        <span aria-hidden="true" className="text-ink-3">
          ·
        </span>
        <span className="font-medium text-ink-2">{formatRoleLabel(role)}</span>
        {aal && (
          <>
            <span aria-hidden="true" className="text-ink-3">
              ·
            </span>
            <span className="font-mono text-[11px] uppercase tracking-wide text-ink-3">
              session {aal}
            </span>
          </>
        )}
        <span aria-hidden="true" className="text-ink-3">
          ·
        </span>
        <Link
          href="/sessions"
          className="font-medium text-accent-ink underline-offset-4 transition-colors duration-150 hover:underline"
        >
          Sessions
        </Link>
      </p>
    </header>
  );
}

export type KpiItem = {
  label: string;
  value: string | number;
  detail?: string;
  href?: string;
  tone?: "default" | "accent" | "warn";
};

const kpiToneStyles = {
  default: "text-ink",
  accent: "text-accent-ink",
  warn: "text-warn",
} as const;

const kpiTopBorderStyles = {
  default: "",
  accent: "border-t-2 border-t-accent-ink",
  warn: "border-t-2 border-t-warn",
} as const;

export function KpiGrid({ items }: { items: readonly KpiItem[] }) {
  const cols =
    items.length >= 4
      ? "sm:grid-cols-2 xl:grid-cols-4"
      : items.length === 3
        ? "sm:grid-cols-3"
        : "sm:grid-cols-2";

  return (
    <section aria-label="Key metrics" className={`grid gap-4 ${cols}`}>
      {items.map((item) => {
        const tone = item.tone ?? "default";
        const valueClass = kpiToneStyles[tone];
        const topBorderClass = kpiTopBorderStyles[tone];
        const inner = (
          <>
            <div className="flex items-start justify-between gap-2">
              <p className="font-mono text-[11px] font-medium uppercase tracking-[0.12em] text-ink-3">
                {item.label}
              </p>
              {item.href && (
                <span
                  aria-hidden="true"
                  className="text-xs text-ink-3 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-accent-ink"
                >
                  →
                </span>
              )}
            </div>
            <p
              className={`mt-2.5 font-mono text-3xl font-semibold tracking-tight tabular-nums ${valueClass}`}
            >
              {item.value}
            </p>
            {item.detail && (
              <p className="mt-2 text-xs leading-relaxed text-ink-3">
                {item.detail}
              </p>
            )}
          </>
        );

        if (item.href) {
          return (
            <Link
              key={item.label}
              href={item.href}
              className={`group block rounded-[var(--radius-md)] border border-line bg-raised p-5 shadow-[var(--lift-sm)] transition-all duration-150 hover:border-line-strong hover:bg-hover active:scale-[0.99] ${topBorderClass}`}
            >
              {inner}
            </Link>
          );
        }

        return (
          <div
            key={item.label}
            className={`rounded-[var(--radius-md)] border border-line bg-raised p-5 shadow-[var(--lift-sm)] ${topBorderClass}`}
          >
            {inner}
          </div>
        );
      })}
    </section>
  );
}

export type ActionCardItem = {
  href: string;
  title: string;
  description: string;
  emphasis?: "primary" | "default";
};

export function ActionGrid({
  heading = "Quick actions",
  items,
}: {
  heading?: string;
  items: readonly ActionCardItem[];
}) {
  return (
    <section className="mt-8">
      <h2 className="mb-3.5 font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-3">
        {heading}
      </h2>
      <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className={`group flex flex-col justify-between rounded-[var(--radius-md)] border p-5 shadow-[var(--lift-sm)] transition-all duration-150 active:scale-[0.99] ${
              item.emphasis === "primary"
                ? "border-accent-ink/35 bg-accent-surface/40 hover:border-accent-ink/60 hover:bg-accent-surface/65"
                : "border-line bg-raised hover:border-line-strong hover:bg-hover"
            }`}
          >
            <div>
              <div className="flex items-start justify-between gap-3">
                <h3 className="text-sm font-semibold text-ink transition-colors duration-150 group-hover:text-accent-ink">
                  {item.title}
                </h3>
                <span
                  aria-hidden="true"
                  className="shrink-0 text-sm text-ink-3 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-accent-ink"
                >
                  →
                </span>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-ink-3">
                {item.description}
              </p>
            </div>
            <p className="mt-4 text-xs font-medium text-accent-ink underline-offset-4 group-hover:underline">
              Open
            </p>
          </Link>
        ))}
      </div>
    </section>
  );
}

export function WorkspaceListSection({
  title,
  count,
  actionHref,
  actionLabel,
  emptyMessage,
  children,
}: {
  title: string;
  count?: number;
  actionHref?: string;
  actionLabel?: string;
  emptyMessage: string;
  children: ReactNode;
}) {
  const isEmpty = count === 0;
  return (
    <section className="mt-8">
      <div className="overflow-hidden rounded-[var(--radius-md)] border border-line bg-raised shadow-[var(--lift-sm)]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-band/60 px-5 py-3.5">
          <h2 className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-3">
            {title}
            {typeof count === "number" ? ` · ${count}` : ""}
          </h2>
          {actionHref && actionLabel && (
            <Link
              href={actionHref}
              className="text-xs font-medium text-accent-ink underline-offset-4 transition-colors duration-150 hover:underline"
            >
              {actionLabel} →
            </Link>
          )}
        </div>
        {isEmpty ? (
          <p className="px-5 py-6 text-sm text-ink-3">{emptyMessage}</p>
        ) : (
          <ul className="divide-y divide-line">{children}</ul>
        )}
      </div>
    </section>
  );
}

/**
 * Extracts daily series points from `api_get_role_analytics` payload safely for
 * inline workspace pulse charts (zero PHI).
 */
export function extractRoleDailyBarData(
  payload: unknown,
  primaryKey: string,
  secondaryKey: string,
): GroupedBarDatum[] {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return [];
  const raw = (payload as Record<string, unknown>).daily_series;
  if (!Array.isArray(raw)) return [];
  const out: GroupedBarDatum[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const row = item as Record<string, unknown>;
    const date = typeof row.date === "string" ? row.date : "";
    if (!date) continue;
    const parts = date.slice(0, 10).split("-");
    const label = parts.length === 3 ? `${parts[1]}/${parts[2]}` : date.slice(0, 5);
    out.push({
      label,
      sublabel: date,
      values: {
        [primaryKey]: Number(row.primary) || 0,
        [secondaryKey]: Number(row.secondary) || 0,
      },
    });
  }
  return out;
}

export function WorkspaceAnalyticsPulse({
  title,
  description,
  ariaLabel,
  dashboardHref,
  data,
  series,
}: {
  title: string;
  description: string;
  ariaLabel: string;
  dashboardHref: string;
  data: GroupedBarDatum[];
  series: GroupedBarSeries[];
}) {
  if (data.length === 0) return null;
  return (
    <section className="mt-8">
      <div className="overflow-hidden rounded-[var(--radius-md)] border border-line bg-raised shadow-[var(--lift-sm)]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-band/60 px-5 py-3.5">
          <div>
            <h2 className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-3">
              {title}
            </h2>
            <p className="mt-0.5 text-xs text-ink-3">{description}</p>
          </div>
          <Link
            href={dashboardHref}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-accent-ink underline-offset-4 transition-colors duration-150 hover:underline"
          >
            <span>Open Analytics Dashboard →</span>
          </Link>
        </div>
        <div className="p-5">
          <GroupedBarChart
            ariaLabel={ariaLabel}
            data={data}
            series={series}
            height={185}
          />
        </div>
      </div>
    </section>
  );
}
