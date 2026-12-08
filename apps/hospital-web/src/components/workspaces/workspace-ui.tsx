import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowRight, ArrowUpRight, BarChart3, Building2, CalendarDays, ClipboardList, FlaskConical, Hospital, Network, Pill, ShieldCheck, Stethoscope } from "lucide-react";
import styles from "./workspace.module.css";
import type { GroupedBarDatum } from "@/components/charts";
export { WorkspaceAnalyticsPulse } from "./workspace-analytics-pulse";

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
    timeZone: timezone || "Asia/Karachi",
  });
}

// Stable facility day for a hydrated chart. Calendar arithmetic in UTC keeps
// date windows exact across daylight-saving transitions in the facility.
export function facilityDayOrdinal(timezone?: string | null): number {
  const parts = new Intl.DateTimeFormat("en", {
    timeZone: timezone || "UTC",
    year: "numeric",
    month: "numeric",
    day: "numeric",
  }).formatToParts(new Date());
  const part = (name: "year" | "month" | "day") =>
    Number(parts.find((item) => item.type === name)?.value);
  return Date.UTC(part("year"), part("month") - 1, part("day"));
}

const roleIcons = {
  doctor: Stethoscope, nurse: ClipboardList, lab_technician: FlaskConical,
  lab_admin: FlaskConical, pharmacist: Pill, clinic_admin: Hospital,
  hospital_admin: Hospital, super_admin: Network,
};

export function WorkspaceHeader({
  eyebrow, title, subtitle, email, role, aal, timezone,
  analyticsHref, analyticsLabel = "Analytics", primaryAction,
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
  primaryAction?: { href: string; label: string };
}) {
  const RoleIcon = roleIcons[role as keyof typeof roleIcons] ?? Building2;
  return (
    <header className={styles.header}>
      <div className={styles.headerBody}>
        <p className={styles.facility}><RoleIcon aria-hidden="true" size={16} />{analyticsHref ? title : eyebrow}</p>
        <h1 className={styles.title}>{analyticsHref ? eyebrow : title}</h1>
        {subtitle && <p className={styles.subtitle}>{subtitle}</p>}
      </div>
      <div className={styles.headerControls}>
        {primaryAction && <Link href={primaryAction.href} className={styles.primary}>{primaryAction.label}<ArrowRight aria-hidden="true" size={16} /></Link>}
        {analyticsHref && <Link href={analyticsHref} className={styles.secondary}><BarChart3 aria-hidden="true" size={16} />{analyticsLabel}</Link>}
      </div>
      <div className={styles.context}>
        <span className={styles.date}><CalendarDays size={15} aria-hidden="true" />{formatToday(timezone)}</span>
        <details className={styles.account}>
          <summary>Account details</summary>
          <div className={styles.accountDetails}>
            <strong>{formatRoleLabel(role)}</strong>
            {email && <span>{email}</span>}
            {aal === "aal2" && <span className={styles.date}><ShieldCheck size={14} aria-hidden="true" />Two-step sign-in verified</span>}
            <Link href="/sessions">Signed-in devices</Link>
          </div>
        </details>
      </div>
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

export function KpiGrid({ items }: { items: readonly KpiItem[] }) {
  return (
    <section aria-label="Key metrics" className={styles.metrics}>
      {items.map(({ label, value, detail, href, tone }) => {
        const content = <>
          <span className={styles.metricLabel}>{label}{href && <ArrowUpRight aria-hidden="true" size={14} />}</span>
          <strong className={styles.metricValue} data-tone={tone} data-unavailable={value === "Unavailable" || undefined}>{value}</strong>
          {detail && <span className={styles.metricDetail}>{detail}</span>}
        </>;
        return href
          ? <Link className={styles.metric} href={href} key={label}>{content}</Link>
          : <div className={styles.metric} key={label}>{content}</div>;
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

export function ActionGrid({ heading = "Quick actions", items }: {
  heading?: string;
  items: readonly ActionCardItem[];
}) {
  return (
    <section className={styles.panel}>
      <div className={styles.panelHeader}><h2>{heading}</h2></div>
      <div className={styles.actionList}>
        {items.map((item) => (
          <Link href={item.href} key={item.href} className={styles.action} data-primary={item.emphasis === "primary" || undefined}>
            <span><strong>{item.title}</strong><small>{item.description}</small></span>
            <ArrowRight aria-hidden="true" size={16} />
          </Link>
        ))}
      </div>
    </section>
  );
}

export function WorkspaceListSection({
  title, count, actionHref, actionLabel, emptyMessage, children,
}: {
  title: string;
  count?: number;
  actionHref?: string;
  actionLabel?: string;
  emptyMessage: string;
  children: ReactNode;
}) {
  return (
    <section className={styles.panel}>
      <div className={styles.panelHeader}>
        <h2>{title}{typeof count === "number" && <span className={styles.count}>{count}</span>}</h2>
        {actionHref && actionLabel && <Link href={actionHref} className={styles.panelLink}>{actionLabel}<ArrowUpRight aria-hidden="true" size={14} /></Link>}
      </div>
      {count === 0 ? <p className={styles.empty}>{emptyMessage}</p> : <ul className={styles.list}>{children}</ul>}
    </section>
  );
}

export function QueueRow({ title, detail, state, href, action, priority }: {
  title: string;
  detail?: ReactNode;
  state?: ReactNode;
  href: string;
  action: string;
  priority?: string | null;
}) {
  const normalized = priority?.trim().toLowerCase();
  return (
    <li className={styles.queueRow}>
      <div className={styles.rowBody}>
        <strong>{title}</strong>
        {detail && <span className={styles.rowDetail}>{detail}</span>}
      </div>
      <div className={styles.rowState}>
        {priority && <span className={styles.priority} data-priority={normalized}>{priority}</span>}
        {state}
      </div>
      <Link href={href} className={styles.rowAction}>{action}<ArrowRight size={14} aria-hidden="true" /></Link>
    </li>
  );
}

export function orderPriority(priority?: string | null): number {
  switch (priority?.toLowerCase()) {
    case "stat": return 0;
    case "asap": return 1;
    case "urgent": return 2;
    default: return 3;
  }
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
  const numeric = (value: unknown) =>
    (typeof value === "number" || (typeof value === "string" && value.trim() !== "")) &&
    Number.isFinite(Number(value));
  for (const item of raw) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const row = item as Record<string, unknown>;
    const date = typeof row.date === "string" ? row.date.slice(0, 10) : "";
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !numeric(row.primary) || !numeric(row.secondary)) continue;
    const parts = date.slice(0, 10).split("-");
    const label = parts.length === 3 ? `${parts[1]}/${parts[2]}` : date.slice(0, 5);
    out.push({
      label,
      sublabel: date,
      values: {
        [primaryKey]: Number(row.primary),
        [secondaryKey]: Number(row.secondary),
      },
    });
  }
  return out;
}
