import Link from "next/link";
import type { ReactNode } from "react";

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
}: {
  eyebrow: string;
  title: string;
  subtitle?: string;
  email?: string | null;
  role?: string | null;
  aal?: string | null;
  timezone?: string | null;
}) {
  return (
    <header className="mb-8">
      <p className="text-xs font-medium uppercase tracking-[0.2em] text-accent-ink">
        {eyebrow}
      </p>
      <h1 className="mt-1 break-words text-2xl font-semibold text-ink">{title}</h1>
      {subtitle && <p className="mt-1 text-sm text-ink-2">{subtitle}</p>}
      <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-3">
        <span>{formatToday(timezone)}</span>
        {email && (
          <>
            <span aria-hidden="true" className="text-ink-4">
              ·
            </span>
            <span className="break-all">{email}</span>
          </>
        )}
        <span aria-hidden="true" className="text-ink-4">
          ·
        </span>
        <span className="text-ink-2">{formatRoleLabel(role)}</span>
        {aal && (
          <>
            <span aria-hidden="true" className="text-ink-4">
              ·
            </span>
            <span>session {aal}</span>
          </>
        )}
        <span aria-hidden="true" className="text-ink-4">
          ·
        </span>
        <Link href="/sessions" className="text-accent-ink underline-offset-2 hover:underline">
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
        const valueClass = kpiToneStyles[item.tone ?? "default"];
        const inner = (
          <>
            <p className={`text-3xl font-semibold tabular-nums ${valueClass}`}>
              {item.value}
            </p>
            <p className="mt-1 text-xs uppercase tracking-wide text-ink-4">{item.label}</p>
            {item.detail && (
              <p className="mt-2 text-xs text-ink-3">{item.detail}</p>
            )}
          </>
        );

        if (item.href) {
          return (
            <Link
              key={item.label}
              href={item.href}
              className="group block rounded-[var(--radius-md)] border border-line bg-raised p-5 transition hover:border-accent/50 hover:bg-accent-surface/20"
            >
              {inner}
            </Link>
          );
        }

        return (
          <div
            key={item.label}
            className="rounded-[var(--radius-md)] border border-line bg-raised p-5"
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
      <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-ink-3">
        {heading}
      </h2>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className={`group flex flex-col justify-between rounded-[var(--radius-md)] border p-4 transition ${
              item.emphasis === "primary"
                ? "border-accent/50 bg-accent-surface/30 hover:border-accent hover:bg-accent-surface/50"
                : "border-line bg-raised hover:border-line-strong hover:bg-sunken"
            }`}
          >
            <div>
              <h3 className="text-sm font-semibold text-ink group-hover:text-accent-ink">
                {item.title}
              </h3>
              <p className="mt-1 text-xs text-ink-3">{item.description}</p>
            </div>
            <p className="mt-3 text-xs font-medium text-accent-ink group-hover:underline">
              Open →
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
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-ink-3">
          {title}
          {typeof count === "number" ? ` · ${count}` : ""}
        </h2>
        {actionHref && actionLabel && (
          <Link
            href={actionHref}
            className="text-xs font-medium text-accent-ink underline-offset-2 hover:underline"
          >
            {actionLabel} →
          </Link>
        )}
      </div>
      <div className="rounded-[var(--radius-md)] border border-line bg-raised">
        {isEmpty ? (
          <p className="p-5 text-sm text-ink-4">{emptyMessage}</p>
        ) : (
          <ul className="divide-y divide-line">{children}</ul>
        )}
      </div>
    </section>
  );
}
