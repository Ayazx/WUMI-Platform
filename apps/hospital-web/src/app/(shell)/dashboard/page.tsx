import { asRecord, readNumber, readNullableNumber, readString, shortDateLabel, parsePlatformAnalytics } from "@/lib/platform-analytics";
import Link from "next/link";
import styles from "./analytics.module.css";
import {
  Activity,
  ArrowUpRight,
  Building2,
  FlaskConical,
  Globe,
  Lock,
  Pill,
  ShieldAlert,
  ShieldCheck,
  TrendingDown,
  TrendingUp,
  Unlock,
} from "lucide-react";
import {
  AnimatedCounter,
  AreaLineChart,
  DonutBreakdownChart,
  GroupedBarChart,
  RadialSlaGauge,
  TimeframeSwitcher,
  type ChartTone,
  type DonutSlice,
  type GroupedBarDatum,
} from "@/components/charts";
import { MotionEnter } from "@/components/motion/motion-enter";
import { Banner } from "@/components/ui/banner";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { StatGrid, type StatItem } from "@/components/ui/stat-card";
import { serverClaims } from "@/lib/auth/claims";
import { refusal } from "@/lib/errors";
import { selectedFacility } from "@/lib/facility-context";
import { formatMoney } from "@/lib/money.mjs";
import { createServerSupabase } from "@/lib/supabase/server";

export const instant = false;

type AnalyticsView =
  | "clinic"
  | "doctor"
  | "lab"
  | "pharmacy"
  | "front_desk"
  | "platform";

type AllowedDays = 7 | 14 | 30 | 90;

const ALLOWED_DAYS: readonly AllowedDays[] = [7, 14, 30, 90];

const VIEW_META: Record<
  AnalyticsView,
  { label: string; subtitle: string; primaryHref: string; primaryLabel: string }
> = {
  clinic: {
    label: "Clinic",
    subtitle:
      "Appointments, collections, diagnostics, and access reviews.",
    primaryHref: "/billing",
    primaryLabel: "Billing",
  },
  doctor: {
    label: "Clinical",
    subtitle:
      "Visits, diagnoses, orders, and prescribing.",
    primaryHref: "/worklist",
    primaryLabel: "Worklist",
  },
  lab: {
    label: "Lab",
    subtitle:
      "Lab orders, turnaround times, critical results, and common tests.",
    primaryHref: "/lab",
    primaryLabel: "Lab inbox",
  },
  pharmacy: {
    label: "Pharmacy",
    subtitle:
      "Prescriptions, dispensing, and safety checks.",
    primaryHref: "/pharmacy",
    primaryLabel: "Pharmacy inbox",
  },
  front_desk: {
    label: "Front Desk",
    subtitle:
      "Appointments, arrivals, missed visits, and record claims.",
    primaryHref: "/queue",
    primaryLabel: "Waiting room",
  },
  platform: {
    label: "Platform",
    subtitle:
      "Facility activity, payments, organization applications, and access reviews.",
    primaryHref: "/platform",
    primaryLabel: "Verification queue",
  },
};

type DailyActivityPoint = {
  date: string;
  appointments: number;
  encounters: number;
};

type DashboardMetrics = {
  windowDays: number;
  dailyActivity: DailyActivityPoint[];
  totalBilled: number;
  totalCollected: number;
  totalOutstanding: number;
  railsVolume: number;
  railsTake: number;
  railsRate: number;
  labReleased: number;
  labPending: number;
  rxDispensed: number;
  rxPending: number;
  activeConsents: number;
  auditedReads: number;
  openIncidents: number;
  writeFrozen: boolean;
};

type RoleKpi = {
  key: string;
  label: string;
  value: number | null;
  unit: string;
  delta_pct: number | null;
  detail: string;
};

type RoleDailyPoint = {
  date: string;
  primary: number;
  secondary: number;
  revenue: number;
};

type PaymentMethodRow = {
  label: string;
  count: number;
  amount: number;
};

type CodedCountRow = {
  code: string;
  display: string;
  count: number;
};

type LabPriorityRow = {
  priority: string;
  total: number;
  within_sla: number;
  released: number;
  avg_tat_minutes: number | null;
};

type PharmacySafetyBreakdown = {
  clean_dispenses: number;
  major_overrides: number;
  contraindicated_blocks: number;
  active_holds: number;
};

type HourlyQueueRow = {
  hour: number;
  count: number;
};

type SettlementSummary = {
  settled: number;
  reconciled: number;
  unbatched_accrued: number;
  rails_take_total: number;
  take_rate: number;
};

type GovernancePosture = {
  active_consents: number;
  audited_reads: number;
  break_glass_total: number;
  break_glass_unreviewed: number;
  open_incidents: number;
  write_frozen: boolean;
};

type RoleAnalytics = {
  roleView: Exclude<AnalyticsView, "platform">;
  windowDays: number;
  timezone: string;
  kpis: RoleKpi[];
  dailySeries: RoleDailyPoint[];
  paymentMethods: PaymentMethodRow[];
  topDiagnoses: CodedCountRow[];
  labPriorities: LabPriorityRow[];
  topLabPanels: CodedCountRow[];
  pharmacySafety: PharmacySafetyBreakdown;
  topMedications: CodedCountRow[];
  hourlyQueue: HourlyQueueRow[];
  settlementSummary: SettlementSummary;
  governance: GovernancePosture;
};

function readBoolean(...candidates: unknown[]): boolean {
  for (const candidate of candidates) {
    if (typeof candidate === "boolean") return candidate;
  }
  return false;
}

function parseDays(raw: string | undefined): AllowedDays {
  const n = Number(raw);
  if (ALLOWED_DAYS.includes(n as AllowedDays)) return n as AllowedDays;
  return 14;
}

function allowedViewsForRole(
  role: string | null | undefined,
  isSuperAdmin: boolean,
  hasFacility: boolean,
): AnalyticsView[] {
  if (isSuperAdmin) {
    return hasFacility
      ? ["platform", "clinic", "doctor", "lab", "pharmacy", "front_desk"]
      : ["platform"];
  }
  switch (role) {
    case "clinic_admin":
    case "hospital_admin":
    case "lab_admin":
      return ["clinic", "doctor", "lab", "pharmacy", "front_desk"];
    case "doctor":
      return ["doctor", "clinic", "lab"];
    case "lab_technician":
      return ["lab"];
    case "pharmacist":
      return ["pharmacy"];
    case "nurse":
      return ["front_desk"];
    default:
      return ["clinic"];
  }
}

function defaultViewForRole(
  role: string | null | undefined,
  isSuperAdmin: boolean,
): AnalyticsView {
  if (isSuperAdmin) return "platform";
  switch (role) {
    case "doctor":
      return "doctor";
    case "lab_technician":
    case "lab_admin":
      return "lab";
    case "pharmacist":
      return "pharmacy";
    case "nurse":
      return "front_desk";
    default:
      return "clinic";
  }
}

function parseView(
  raw: string | undefined,
  allowed: readonly AnalyticsView[],
  fallback: AnalyticsView,
): AnalyticsView {
  if (raw && (allowed as readonly string[]).includes(raw)) {
    return raw as AnalyticsView;
  }
  return allowed.includes(fallback) ? fallback : (allowed[0] ?? "clinic");
}

function parseDailyActivity(raw: unknown): DailyActivityPoint[] {
  if (!Array.isArray(raw)) return [];
  const points: DailyActivityPoint[] = [];
  for (const item of raw) {
    const row = asRecord(item);
    if (!row) continue;
    const rawDate =
      readString(row.date) || readString(row.day) || readString(row.bucket);
    if (!rawDate) continue;
    points.push({
      date: rawDate,
      appointments: Math.max(
        0,
        readNumber(row.appointments, row.appointments_count, row.booked),
      ),
      encounters: Math.max(
        0,
        readNumber(row.encounters, row.encounters_count, row.visits),
      ),
    });
  }
  return points;
}

function parseDashboardMetrics(payload: unknown): DashboardMetrics | null {
  const root = asRecord(payload);
  if (!root) return null;

  const finance = asRecord(root.finance);
  const revenue = finance ?? asRecord(root.revenue) ?? asRecord(root.billing);
  const rails = asRecord(root.rails) ?? finance;
  const diagnostics = asRecord(root.diagnostics);
  const lab = asRecord(root.lab) ?? diagnostics;
  const pharmacy = asRecord(root.pharmacy) ?? asRecord(root.rx) ?? diagnostics;
  const governance =
    asRecord(root.governance) ?? asRecord(root.audit) ?? asRecord(root.safety);

  const totalBilled = Math.max(
    0,
    readNumber(
      revenue?.total_billed,
      revenue?.billed,
      root.total_billed,
      root.billed,
    ),
  );
  const totalCollected = Math.max(
    0,
    readNumber(
      revenue?.total_collected,
      revenue?.collected,
      root.total_collected,
      root.collected,
    ),
  );
  const explicitOutstanding = readNumber(
    revenue?.outstanding,
    revenue?.total_outstanding,
    root.outstanding,
    root.total_outstanding,
  );
  const totalOutstanding =
    explicitOutstanding > 0
      ? explicitOutstanding
      : Math.max(0, totalBilled - totalCollected);

  const railsRateCandidate = readNumber(rails?.rate, root.rails_rate);
  const railsRate = railsRateCandidate > 0 ? railsRateCandidate : 0.025;
  const railsVolume = Math.max(
    0,
    readNumber(
      rails?.rails_volume,
      rails?.volume,
      rails?.base,
      root.rails_volume,
      totalCollected,
    ),
  );
  const explicitRailsTake = readNumber(
    rails?.rails_take,
    rails?.take,
    rails?.fees,
    root.rails_take,
    root.rails_fees,
  );
  const railsTake =
    explicitRailsTake > 0 ? explicitRailsTake : Math.round(railsVolume * railsRate);

  const labReleased = Math.max(
    0,
    readNumber(
      lab?.lab_released,
      lab?.released,
      lab?.completed,
      root.lab_released,
      root.labs_released,
    ),
  );
  const labPending = Math.max(
    0,
    readNumber(
      lab?.lab_pending,
      lab?.pending,
      lab?.open,
      root.lab_pending,
      root.labs_pending,
    ),
  );

  const rxDispensed = Math.max(
    0,
    readNumber(
      pharmacy?.pharmacy_dispensed,
      pharmacy?.dispensed,
      pharmacy?.completed,
      root.rx_dispensed,
      root.pharmacy_dispensed,
    ),
  );
  const rxPending = Math.max(
    0,
    readNumber(
      pharmacy?.pharmacy_pending,
      pharmacy?.pending,
      pharmacy?.open,
      root.rx_pending,
      root.pharmacy_pending,
    ),
  );

  return {
    windowDays: readNumber(root.window_days, root.days) || 14,
    dailyActivity: parseDailyActivity(root.daily_activity),
    totalBilled,
    totalCollected,
    totalOutstanding,
    railsVolume,
    railsTake,
    railsRate,
    labReleased,
    labPending,
    rxDispensed,
    rxPending,
    activeConsents: Math.max(
      0,
      readNumber(
        governance?.active_consents,
        root.active_consents,
        root.consents_active,
      ),
    ),
    auditedReads: Math.max(
      0,
      readNumber(
        governance?.audited_reads_window,
        governance?.audited_reads,
        governance?.audit_reads,
        root.audited_reads,
        root.audit_reads_window,
      ),
    ),
    openIncidents: Math.max(
      0,
      readNumber(
        governance?.open_incidents,
        root.open_incidents,
        root.incidents_open,
      ),
    ),
    writeFrozen: readBoolean(
      governance?.write_frozen,
      governance?.frozen,
      root.write_frozen,
      root.frozen,
    ),
  };
}

function parseRoleAnalytics(
  payload: unknown,
  fallbackView: Exclude<AnalyticsView, "platform">,
): RoleAnalytics | null {
  const root = asRecord(payload);
  if (!root) return null;

  const breakdowns = asRecord(root.breakdowns) ?? {};
  const governance = asRecord(root.governance) ?? {};
  const safetyRaw = asRecord(breakdowns.pharmacy_safety) ?? {};
  const settlementRaw = asRecord(breakdowns.settlement_summary) ?? {};

  const kpis: RoleKpi[] = Array.isArray(root.kpis)
    ? root.kpis
        .map((item) => {
          const row = asRecord(item);
          if (!row) return null;
          return {
            key: readString(row.key),
            label: readString(row.label),
            value: readNullableNumber(row.value),
            unit: readString(row.unit, "count"),
            delta_pct: readNullableNumber(row.delta_pct),
            detail: readString(row.detail),
          };
        })
        .filter((x): x is RoleKpi => x !== null && x.label.length > 0)
    : [];

  const dailySeries: RoleDailyPoint[] = Array.isArray(root.daily_series)
    ? root.daily_series
        .map((item) => {
          const row = asRecord(item);
          if (!row) return null;
          const date = readString(row.date);
          if (!date) return null;
          return {
            date,
            primary: Math.max(0, readNumber(row.primary)),
            secondary: Math.max(0, readNumber(row.secondary)),
            revenue: Math.max(0, readNumber(row.revenue)),
          };
        })
        .filter((x): x is RoleDailyPoint => x !== null)
    : [];

  const paymentMethods: PaymentMethodRow[] = Array.isArray(
    breakdowns.payment_methods,
  )
    ? breakdowns.payment_methods
        .map((item) => {
          const row = asRecord(item);
          if (!row) return null;
          return {
            label: readString(row.label, "other"),
            count: Math.max(0, readNumber(row.count)),
            amount: Math.max(0, readNumber(row.amount)),
          };
        })
        .filter((x): x is PaymentMethodRow => x !== null)
    : [];

  const parseCoded = (raw: unknown): CodedCountRow[] =>
    Array.isArray(raw)
      ? raw
          .map((item) => {
            const row = asRecord(item);
            if (!row) return null;
            return {
              code: readString(row.code),
              display: readString(row.display, readString(row.code)),
              count: Math.max(0, readNumber(row.count)),
            };
          })
          .filter((x): x is CodedCountRow => x !== null && x.display.length > 0)
      : [];

  const labPriorities: LabPriorityRow[] = Array.isArray(breakdowns.lab_priorities)
    ? breakdowns.lab_priorities
        .map((item) => {
          const row = asRecord(item);
          if (!row) return null;
          return {
            priority: readString(row.priority, "routine"),
            total: Math.max(0, readNumber(row.total)),
            within_sla: Math.max(0, readNumber(row.within_sla)),
            released: Math.max(0, readNumber(row.released)),
            avg_tat_minutes: readNullableNumber(row.avg_tat_minutes),
          };
        })
        .filter((x): x is LabPriorityRow => x !== null)
    : [];

  const hourlyQueue: HourlyQueueRow[] = Array.isArray(breakdowns.hourly_queue)
    ? breakdowns.hourly_queue
        .map((item) => {
          const row = asRecord(item);
          if (!row) return null;
          return {
            hour: Math.max(0, Math.min(23, Math.round(readNumber(row.hour)))),
            count: Math.max(0, readNumber(row.count)),
          };
        })
        .filter((x): x is HourlyQueueRow => x !== null)
    : [];

  return {
    roleView:
      (readString(root.role_view, fallbackView) as Exclude<
        AnalyticsView,
        "platform"
      >) || fallbackView,
    windowDays: readNumber(root.window_days) || 14,
    timezone: readString(root.timezone, "Asia/Karachi"),
    kpis,
    dailySeries,
    paymentMethods,
    topDiagnoses: parseCoded(breakdowns.top_diagnoses),
    labPriorities,
    topLabPanels: parseCoded(breakdowns.top_lab_panels),
    pharmacySafety: {
      clean_dispenses: Math.max(0, readNumber(safetyRaw.clean_dispenses)),
      major_overrides: Math.max(0, readNumber(safetyRaw.major_overrides)),
      contraindicated_blocks: Math.max(
        0,
        readNumber(safetyRaw.contraindicated_blocks),
      ),
      active_holds: Math.max(0, readNumber(safetyRaw.active_holds)),
    },
    topMedications: parseCoded(breakdowns.top_medications),
    hourlyQueue,
    settlementSummary: {
      settled: Math.max(0, readNumber(settlementRaw.settled)),
      reconciled: Math.max(0, readNumber(settlementRaw.reconciled)),
      unbatched_accrued: Math.max(0, readNumber(settlementRaw.unbatched_accrued)),
      rails_take_total: Math.max(0, readNumber(settlementRaw.rails_take_total)),
      take_rate:
        readNumber(settlementRaw.take_rate) > 0
          ? readNumber(settlementRaw.take_rate)
          : 0.025,
    },
    governance: {
      active_consents: Math.max(0, readNumber(governance.active_consents)),
      audited_reads: Math.max(0, readNumber(governance.audited_reads)),
      break_glass_total: Math.max(0, readNumber(governance.break_glass_total)),
      break_glass_unreviewed: Math.max(
        0,
        readNumber(governance.break_glass_unreviewed),
      ),
      open_incidents: Math.max(0, readNumber(governance.open_incidents)),
      write_frozen: readBoolean(governance.write_frozen),
    },
  };
}

function formatHourLabel(hour: number): string {
  const h = ((hour % 24) + 24) % 24;
  return `${String(h).padStart(2, "0")}:00`;
}

function humanizeCode(raw: string): string {
  return raw
    .replace(/_/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function percent(part: number, total: number): number {
  if (total <= 0) return 0;
  return Math.min(100, Math.round((part / total) * 100));
}

function formatKpiValue(kpi: RoleKpi): string {
  if (kpi.value === null) return "No data";
  if (kpi.unit === "PKR") return formatMoney(kpi.value, "PKR");
  if (kpi.unit === "%") return `${kpi.value}%`;
  if (kpi.unit === "min") return `${kpi.value} min`;
  return new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 }).format(
    kpi.value,
  );
}

function DeltaPill({ delta }: { delta: number | null }) {
  if (delta === null || !Number.isFinite(delta)) return null;
  const positive = delta >= 0;
  return (
    <span
      className={`inline-flex items-center gap-0.5 rounded-[var(--radius-sm)] border px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums ${
        positive
          ? "border-success/35 bg-success-surface text-success"
          : "border-warn/35 bg-warn-surface text-warn"
      }`}
    >
      {positive ? (
        <TrendingUp className="h-3 w-3" aria-hidden="true" />
      ) : (
        <TrendingDown className="h-3 w-3" aria-hidden="true" />
      )}
      <span>
        {positive ? "+" : ""}
        {delta.toFixed(1)}%
      </span>
    </span>
  );
}

function RoleKpiStrip({ kpis }: { kpis: readonly RoleKpi[] }) {
  if (kpis.length === 0) return null;
  return (
    <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {kpis.map((kpi) => (
        <div
          key={kpi.key}
          className="rounded-[var(--radius-md)] border border-line bg-raised px-4 py-3.5 shadow-[var(--lift-sm)]"
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <p className="min-w-0 break-words text-sm font-medium text-ink-3">
              {kpi.label}
            </p>
            <DeltaPill delta={kpi.delta_pct} />
          </div>
          <p className="mt-2 font-mono text-xl font-semibold tracking-tight text-ink tabular-nums">
            {kpi.value === null || kpi.unit === "PKR" ? (
              formatKpiValue(kpi)
            ) : (
              <AnimatedCounter
                value={kpi.value}
                decimals={Number.isInteger(kpi.value) ? 0 : 1}
                suffix={
                  kpi.unit === "%" ? "%" : kpi.unit === "min" ? " min" : ""
                }
              />
            )}
          </p>
          {kpi.detail && <p className="mt-1 text-sm text-ink-3">{kpi.detail}</p>}
        </div>
      ))}
    </div>
  );
}

function RankedBarList({
  items,
  emptyMessage,
  tone = "tide",
}: {
  items: readonly CodedCountRow[];
  emptyMessage: string;
  tone?: "tide" | "accent" | "success";
}) {
  if (items.length === 0) {
    return (
      <p className="rounded-[var(--radius-sm)] border border-line bg-sunken/60 px-4 py-6 text-center text-xs text-ink-3">
        {emptyMessage}
      </p>
    );
  }
  const max = Math.max(1, ...items.map((i) => i.count));
  const barClass =
    tone === "accent"
      ? "bg-accent-ink"
      : tone === "success"
        ? "bg-success"
        : "bg-tide";

  return (
    <ul className="space-y-2.5">
      {items.map((item) => {
        const widthPct = Math.max(6, Math.round((item.count / max) * 100));
        return (
          <li key={`${item.code}-${item.display}`} className="space-y-1">
            <div className="flex items-baseline justify-between gap-2 text-xs">
              <span className="min-w-0 truncate font-medium text-ink">
                {item.display}
                {item.code && item.code !== item.display && (
                  <span className="ml-1.5 font-mono text-[11px] text-ink-3">
                    {item.code}
                  </span>
                )}
              </span>
              <span className="shrink-0 font-mono font-semibold text-ink tabular-nums">
                {item.count}
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-sunken">
              <div
                className={`h-full rounded-full ${barClass}`}
                style={{ width: `${widthPct}%` }}
              />
            </div>
          </li>
        );
      })}
    </ul>
  );
}

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string; days?: string }>;
}) {
  const [sp, supabase] = await Promise.all([
    searchParams,
    createServerSupabase(),
  ]);
  const [claims, facility] = await Promise.all([
    serverClaims(supabase),
    selectedFacility(supabase),
  ]);

  const isSuperAdmin =
    claims.role === "super_admin" || facility?.role === "super_admin";
  const effectiveRole = facility?.role ?? claims.role ?? null;
  const days = parseDays(sp.days);
  const allowedViews = allowedViewsForRole(
    effectiveRole,
    isSuperAdmin,
    Boolean(facility),
  );
  const fallbackView = defaultViewForRole(effectiveRole, isSuperAdmin);
  const activeView = parseView(sp.view, allowedViews, fallbackView);

  const [roleRes, metricsRes, platformRes] = await Promise.all([
    activeView !== "platform" && facility
      ? supabase.rpc("api_get_role_analytics", {
          p_organization_id: facility.id,
          p_role_view: activeView,
          p_days: days,
        })
      : Promise.resolve({ data: null, error: null }),
    activeView === "clinic" && facility
      ? supabase.rpc("api_get_facility_dashboard_metrics", {
          p_organization_id: facility.id,
          p_days: days,
        })
      : Promise.resolve({ data: null, error: null }),
    activeView === "platform" && isSuperAdmin
      ? supabase.rpc("api_get_platform_analytics", { p_days: days })
      : Promise.resolve({ data: null, error: null }),
  ]);

  const roleAnalytics =
    activeView !== "platform" && !roleRes.error
      ? parseRoleAnalytics(roleRes.data, activeView)
      : null;
  const metrics =
    activeView === "clinic" && !metricsRes.error
      ? parseDashboardMetrics(metricsRes.data)
      : null;
  const platformAnalytics =
    activeView === "platform" && !platformRes.error
      ? parsePlatformAnalytics(platformRes.data)
      : null;

  const viewMeta = VIEW_META[activeView];

  // Clinic view derived metrics (combining baseline + role analytics seamlessly)
  const billed = metrics?.totalBilled ?? 0;
  const collected =
    metrics?.totalCollected ??
    roleAnalytics?.kpis.find((k) => k.key === "revenue_collected")?.value ??
    0;
  const outstanding =
    metrics?.totalOutstanding ??
    roleAnalytics?.kpis.find((k) => k.key === "outstanding_balance")?.value ??
    0;
  const collectionPct = percent(collected, billed || collected + outstanding);

  const labReleased = metrics?.labReleased ?? 0;
  const labPending = metrics?.labPending ?? 0;
  const labTotal = labReleased + labPending;
  const rxDispensed = metrics?.rxDispensed ?? 0;
  const rxPending = metrics?.rxPending ?? 0;
  const rxTotal = rxDispensed + rxPending;
  const completedDiagnostics = labReleased + rxDispensed;

  const governance: GovernancePosture = roleAnalytics?.governance ?? {
    active_consents: metrics?.activeConsents ?? 0,
    audited_reads: metrics?.auditedReads ?? 0,
    break_glass_total: 0,
    break_glass_unreviewed: 0,
    open_incidents: metrics?.openIncidents ?? 0,
    write_frozen: metrics?.writeFrozen ?? false,
  };

  // Canonical 4 KPI cards on Clinic view (preserving next-wave.spec.ts assertions)
  const clinicStats: StatItem[] =
    activeView === "clinic" && (metrics || roleAnalytics)
      ? [
          {
            label: "Revenue collected",
            value: formatMoney(collected, "PKR"),
            detail: `${collectionPct}% of ${formatMoney(billed, "PKR")} billed`,
            href: "/billing",
            tone: "accent",
          },
          {
            label: "Active consents",
            value: governance.active_consents,
            detail: `${governance.audited_reads} audited reads (${days}d)`,
            href: "/operations",
          },
          {
            label: "Reports and prescriptions completed",
            value: completedDiagnostics,
            detail: `${labReleased}/${labTotal} labs · ${rxDispensed}/${rxTotal} Rx`,
            href: "/lab",
          },
          {
            label: "Incidents and access reviews",
            value: governance.write_frozen
              ? "Frozen"
              : governance.break_glass_unreviewed + governance.open_incidents > 0
                ? `${governance.break_glass_unreviewed + governance.open_incidents} open`
                : "None open",
            detail: governance.write_frozen
              ? "Clinical writes paused"
              : governance.break_glass_unreviewed > 0
                ? `${governance.break_glass_unreviewed} emergency access reviews pending`
                : governance.open_incidents > 0
                  ? "Open operational incidents"
                  : "Writes open · 0 incidents",
            href: "/operations",
            tone: governance.write_frozen
              ? "danger"
              : governance.open_incidents > 0 ||
                  governance.break_glass_unreviewed > 0
                ? "warn"
                : "default",
          },
        ]
      : [];

  // Primary daily series for Clinic view (role analytics daily_series, fallback to baseline dailyActivity)
  const clinicDailyBarData: GroupedBarDatum[] =
    roleAnalytics && roleAnalytics.dailySeries.length > 0
      ? roleAnalytics.dailySeries.map((pt) => ({
          label: shortDateLabel(pt.date),
          sublabel: pt.date,
          values: {
            appointments: pt.primary,
            encounters: pt.secondary,
          },
        }))
      : (metrics?.dailyActivity ?? []).map((pt) => ({
          label: shortDateLabel(pt.date),
          sublabel: pt.date,
          values: {
            appointments: pt.appointments,
            encounters: pt.encounters,
          },
        }));

  const totalClinicAppts = clinicDailyBarData.reduce(
    (sum, d) => sum + (d.values.appointments ?? 0),
    0,
  );
  const totalClinicEncs = clinicDailyBarData.reduce(
    (sum, d) => sum + (d.values.encounters ?? 0),
    0,
  );

  // Payment method donut slices (clinic view)
  const paymentDonutSlices: DonutSlice[] = (
    roleAnalytics?.paymentMethods ?? []
  ).map((pm, idx) => {
    const tones: ChartTone[] = ["tide", "accent", "success", "warn", "ink"];
    return {
      id: pm.label,
      label: humanizeCode(pm.label),
      value: pm.amount,
      detail: `${pm.count} txn`,
      tone: tones[idx % tones.length],
    };
  });

  // Diagnosis case-mix donut slices (clinic & doctor views)
  const diagnosisDonutSlices: DonutSlice[] = (
    roleAnalytics?.topDiagnoses ?? []
  )
    .slice(0, 6)
    .map((dx, idx) => {
      const tones: ChartTone[] = ["tide", "accent", "success", "warn", "danger", "ink"];
      return {
        id: dx.code,
        label: dx.display,
        value: dx.count,
        detail: dx.code,
        tone: tones[idx % tones.length],
      };
    });

  // Lab priority donut slices
  const labPrioritySlices: DonutSlice[] = (
    roleAnalytics?.labPriorities ?? []
  ).map((lp) => {
    const tone: ChartTone =
      lp.priority === "stat"
        ? "danger"
        : lp.priority === "urgent"
          ? "warn"
          : "tide";
    return {
      id: lp.priority,
      label: humanizeCode(lp.priority),
      value: lp.total,
      detail: lp.avg_tat_minutes === null ? "No eligible releases" : `${lp.avg_tat_minutes} min average`,
      tone,
    };
  });

  // Pharmacy safety donut slices
  const pharmacySafetySlices: DonutSlice[] = roleAnalytics
    ? [
        {
          id: "clean",
          label: "Dispenses without safety alerts",
          value: roleAnalytics.pharmacySafety.clean_dispenses,
          tone: "success",
        },
        {
          id: "overrides",
          label: "Major overrides",
          value: roleAnalytics.pharmacySafety.major_overrides,
          tone: "warn",
        },
        {
          id: "blocks",
          label: "Contraindicated stops",
          value: roleAnalytics.pharmacySafety.contraindicated_blocks,
          tone: "danger",
        },
        {
          id: "holds",
          label: "Active safety holds",
          value: roleAnalytics.pharmacySafety.active_holds,
          tone: "tide",
        },
      ]
    : [];

  const activeError = roleRes.error ?? metricsRes.error ?? platformRes.error;

  const attention: { label: string; href: string; count: number }[] = [];
  if (activeView === "platform" && platformAnalytics?.organizations.pending) {
    attention.push({ label: "Applications awaiting verification", href: "/platform", count: platformAnalytics.organizations.pending });
  }
  if (activeView === "clinic" && facility && roleAnalytics && (isSuperAdmin || effectiveRole === "clinic_admin" || effectiveRole === "hospital_admin")) {
    if (roleAnalytics.governance.break_glass_unreviewed > 0) {
      attention.push({ label: "Emergency access reviews", href: "/operations#break-glass-queue", count: roleAnalytics.governance.break_glass_unreviewed });
    }
    if (roleAnalytics.governance.open_incidents > 0) {
      attention.push({ label: "Open facility incidents", href: "/operations", count: roleAnalytics.governance.open_incidents });
    }
  }

  return (
    <div>
      <MotionEnter delayMs={0} className={styles.heading}>
        <PageHeader
          kicker={viewMeta.label}
          title="Analytics"
          subtitle={activeView === "platform" || facility
            ? `${activeView === "platform" ? "Wumi Health network" : facility?.name} · Last ${days} days. ${viewMeta.subtitle}`
            : "Choose an active facility to view analytics."}
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <TimeframeSwitcher
                activeDays={days}
                basePath="/dashboard"
                extraParams={{ view: activeView }}
              />
              {(facility || activeView === "platform") && (
                  <Link
                    href={viewMeta.primaryHref}
                    className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-line-strong bg-raised px-3 py-1.5 text-xs font-semibold text-ink-2 transition-colors hover:bg-hover hover:text-ink"
                  >
                    <span>{viewMeta.primaryLabel}</span>
                    <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
              )}
            </div>
          }
        />
      </MotionEnter>

      {allowedViews.length > 1 && (
        <MotionEnter delayMs={30}>
          <div
            role="navigation"
            aria-label="Analytics role views"
            className="mb-6 flex flex-wrap items-center gap-1.5 rounded-[var(--radius-md)] border border-line bg-band/60 p-1.5"
          >
            {allowedViews.map((v) => {
              const isActive = v === activeView;
              return (
                <Link
                  key={v}
                  href={`/dashboard?view=${v}&days=${days}`}
                  aria-current={isActive ? "page" : undefined}
                  className={`rounded-[var(--radius-sm)] px-3 py-1.5 text-xs font-semibold transition-all duration-150 active:scale-[0.98] ${
                    isActive
                      ? "bg-accent text-accent-fg shadow-[var(--lift-sm)]"
                      : "text-ink-2 hover:bg-hover hover:text-ink"
                  }`}
                >
                  {VIEW_META[v].label}
                </Link>
              );
            })}
          </div>
        </MotionEnter>
      )}

      {attention.length > 0 && (
        <section aria-labelledby="analytics-attention" className={styles.attention}>
          <h2 id="analytics-attention">Needs review</h2>
          {attention.map((item) => <Link key={item.href} href={item.href}><strong>{item.count}</strong>{item.label}<ArrowUpRight size={14} aria-hidden="true" /></Link>)}
        </section>
      )}

      {activeError && (
        <Banner tone="danger">{refusal(activeError.message)}</Banner>
      )}

      {/* ── PLATFORM NETWORK ANALYTICS (SUPER ADMIN) ────────────────────────── */}
      {activeView === "platform" ? (
        !platformAnalytics ? (
          <SectionCard noPadding>
            <EmptyState
              icon={<Globe className="h-5 w-5" aria-hidden="true" />}
              title="Platform analytics unavailable"
              description="Network figures could not be loaded. Try again shortly."
              actionHref="/platform"
              actionLabel="Open Verification Queue"
            />
          </SectionCard>
        ) : (
          <div className="space-y-6">
            <MotionEnter delayMs={50}>
              <StatGrid
                items={[
                  {
                    label: "Verified organizations",
                    value: `${platformAnalytics.organizations.verified} / ${platformAnalytics.organizations.total}`,
                    detail: `${platformAnalytics.organizations.pending} pending verification`,
                    href: "/platform",
                    tone: "accent",
                  },
                  {
                    label: "Network clinical volume",
                    value:
                      platformAnalytics.networkTotals.encounters +
                      platformAnalytics.networkTotals.lab_reports +
                      platformAnalytics.networkTotals.dispenses,
                    detail: `${platformAnalytics.networkTotals.encounters} encounters · ${platformAnalytics.networkTotals.lab_reports} labs · ${platformAnalytics.networkTotals.dispenses} Rx`,
                    href: "/platform",
                  },
                  {
                    label: "Wumi payments processed",
                    value: formatMoney(platformAnalytics.railsGmvTotal, "PKR"),
                    detail: `${formatMoney(platformAnalytics.railsFeeTotal, "PKR")} fee · ${platformAnalytics.totalSettlementBatches} settled batches`,
                    href: "/rails",
                    tone: "accent",
                  },
                  {
                    label: "Network governance",
                    value:
                      platformAnalytics.unreviewedBreakGlass +
                        platformAnalytics.openIncidents >
                      0
                        ? `${platformAnalytics.unreviewedBreakGlass + platformAnalytics.openIncidents} open`
                        : "No open incidents",
                    detail: `${platformAnalytics.unreviewedBreakGlass} emergency access reviews pending · ${platformAnalytics.openIncidents} incidents`,
                    href: "/operations",
                    tone:
                      platformAnalytics.unreviewedBreakGlass +
                        platformAnalytics.openIncidents >
                      0
                        ? "warn"
                        : "default",
                  },
                ]}
              />
            </MotionEnter>

            <MotionEnter delayMs={90}>
              <SectionCard
                title={`${days}-Day Network Clinical Volume`}
                titleId="platform-activity-heading"
                description="Aggregate encounters, released lab reports, and pharmacy dispenses across all verified facilities."
              >
                <GroupedBarChart
                  ariaLabel={`${days}-day network clinical volume: ${platformAnalytics.networkTotals.encounters} encounters, ${platformAnalytics.networkTotals.lab_reports} labs, ${platformAnalytics.networkTotals.dispenses} dispenses`}
                  data={platformAnalytics.networkDailyActivity.map((d) => ({
                    label: shortDateLabel(d.date),
                    sublabel: d.date,
                    values: {
                      encounters: d.encounters,
                      labs: d.labs,
                      dispenses: d.dispenses,
                    },
                  }))}
                  series={[
                    { key: "encounters", label: "Encounters", tone: "accent" },
                    { key: "labs", label: "Lab reports", tone: "tide" },
                    { key: "dispenses", label: "Dispenses", tone: "success" },
                  ]}
                  height={230}
                />
              </SectionCard>
            </MotionEnter>

            <MotionEnter delayMs={130}>
              <div className="grid gap-6 lg:grid-cols-2">
                <SectionCard
                  title="Daily payment volume"
                  titleId="platform-gmv-heading"
                  description="Gross value of payments processed across facilities, in PKR."
                >
                  <AreaLineChart
                    ariaLabel={`${days}-day Wumi Rails gross merchandise volume in PKR`}
                    unit="PKR"
                    series={[
                      {
                        id: "gmv",
                        label: "Payment volume",
                        tone: "tide",
                        unit: "PKR",
                        points: platformAnalytics.networkDailyActivity.map(
                          (d) => ({
                            label: shortDateLabel(d.date),
                            sublabel: d.date,
                            value: d.rails_gmv,
                          }),
                        ),
                      },
                    ]}
                    height={210}
                  />
                </SectionCard>

                <SectionCard
                  title="Facilities and verification"
                  titleId="platform-footprint-heading"
                  description="Active facilities by type and verification status."
                >
                  <DonutBreakdownChart
                    ariaLabel="Facilities by type across the Wumi network"
                    centerLabel="Facilities"
                    slices={platformAnalytics.facilitiesByType.map((f, idx) => {
                      const tones: ChartTone[] = [
                        "tide",
                        "accent",
                        "success",
                        "warn",
                        "ink",
                      ];
                      return {
                        id: f.type,
                        label: humanizeCode(f.type),
                        value: f.total,
                        detail: `${f.active} active`,
                        tone: tones[idx % tones.length],
                      };
                    })}
                  />
                </SectionCard>
              </div>
            </MotionEnter>
          </div>
        )
      ) : !facility ? (
        <SectionCard noPadding>
          <EmptyState
            icon={<Building2 className="h-5 w-5" aria-hidden="true" />}
            title="Choose a facility"
            description="Choose an active facility to view its figures."
          />
        </SectionCard>
      ) : activeView === "clinic" ? (
        !metrics || !roleAnalytics ? (
          <div className="space-y-5">
          <SectionCard noPadding>
            <EmptyState
              icon={<Activity className="h-5 w-5" aria-hidden="true" />}
              title={metrics || roleAnalytics ? "Some clinic figures are unavailable" : "Clinic figures unavailable"}
              description={metrics || roleAnalytics ? "Available figures are shown below. Reload this page to retry the other measures." : "Figures for this facility could not be loaded. Try again shortly."}
              actionHref="/"
              actionLabel="Return to workspace"
            />
          </SectionCard>
          {metrics && <StatGrid items={[
            { label: "Revenue collected", value: formatMoney(metrics.totalCollected, "PKR"), href: "/billing" },
            { label: "Active consents", value: metrics.activeConsents, href: "/operations" },
            { label: "Released lab reports", value: metrics.labReleased, href: "/lab" },
            { label: "Dispensed prescriptions", value: metrics.rxDispensed, href: "/pharmacy" },
          ]} />}
          {roleAnalytics && <RoleKpiStrip kpis={roleAnalytics.kpis} />}
          </div>
        ) : (
          <div className="space-y-6">
            <MotionEnter delayMs={50}>
              <StatGrid items={clinicStats} />
            </MotionEnter>

            {roleAnalytics && roleAnalytics.kpis.length > 0 && (
              <MotionEnter delayMs={75}>
                <RoleKpiStrip kpis={roleAnalytics.kpis.filter((kpi) => !["revenue_collected", "active_consents"].includes(kpi.key))} />
              </MotionEnter>
            )}

            <MotionEnter delayMs={100}>
              <SectionCard
                title={`Appointments and visits · ${days} days`}
                titleId="daily-activity-heading"
                description="Daily counts of scheduled appointments and recorded visits."
                action={
                  <Link
                    href="/schedule"
                    className="inline-flex items-center gap-1 text-xs font-medium text-accent-ink hover:underline"
                  >
                    <span>Schedule</span>
                    <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                }
              >
                {clinicDailyBarData.length === 0 ? (
                  <EmptyState
                    icon={<Activity className="h-5 w-5" aria-hidden="true" />}
                    title="No daily activity recorded"
                    description={`Appointments and encounters over the last ${days} days will populate this chart automatically.`}
                  />
                ) : (
                  <GroupedBarChart
                    ariaLabel={`${days}-day patient flow and encounters chart: ${totalClinicAppts} appointments and ${totalClinicEncs} encounters`}
                    data={clinicDailyBarData}
                    series={[
                      { key: "appointments", label: "Appointments", tone: "tide" },
                      { key: "encounters", label: "Encounters", tone: "accent" },
                    ]}
                    height={230}
                  />
                )}
              </SectionCard>
            </MotionEnter>

            <MotionEnter delayMs={135}>
              <div className="grid gap-6 lg:grid-cols-2">
                <SectionCard
                  title="Collections and settlements"
                  titleId="revenue-rails-heading"
                  description="Collections, payment methods, and settlement batches."
                  action={
                    <Link
                      href="/rails"
                      className="inline-flex items-center gap-1 text-xs font-medium text-accent-ink hover:underline"
                    >
                      <span>Settlement ledger</span>
                      <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  }
                >
                  <div className="space-y-5">
                    {roleAnalytics &&
                      roleAnalytics.dailySeries.some((d) => d.revenue > 0) && (
                        <AreaLineChart
                          ariaLabel={`${days}-day daily revenue collected trend in PKR`}
                          unit="PKR"
                          series={[
                            {
                              id: "revenue",
                              label: "Daily collections",
                              tone: "accent",
                              unit: "PKR",
                              points: roleAnalytics.dailySeries.map((d) => ({
                                label: shortDateLabel(d.date),
                                sublabel: d.date,
                                value: d.revenue,
                              })),
                            },
                          ]}
                          height={175}
                        />
                      )}

                    <div>
                      <div className="mb-2 flex items-baseline justify-between gap-2">
                        <span className="text-xs font-medium text-ink-3">
                          Collection progress
                        </span>
                        <span className="font-mono text-sm font-semibold text-accent-ink tabular-nums">
                          {collectionPct}% collected
                        </span>
                      </div>
                      <svg
                        viewBox="0 0 400 12"
                        className="h-3 w-full overflow-hidden rounded-full"
                        role="img"
                        aria-label={`Collected ${formatMoney(collected, "PKR")} of ${formatMoney(billed, "PKR")} billed (${collectionPct}%)`}
                      >
                        <desc>
                          {`Collected ${formatMoney(collected, "PKR")} · Outstanding ${formatMoney(outstanding, "PKR")}`}
                        </desc>
                        <rect
                          x="0"
                          y="0"
                          width="400"
                          height="12"
                          rx="6"
                          className="fill-current text-sunken"
                        />
                        <rect
                          x="0"
                          y="0"
                          width={Math.max(
                            0,
                            Math.min(400, (collectionPct / 100) * 400),
                          )}
                          height="12"
                          rx="6"
                          className="fill-current text-accent-ink"
                        />
                      </svg>
                      <div className="mt-3 grid grid-cols-2 gap-3">
                        <div className="rounded-[var(--radius-sm)] border border-line bg-sunken/70 p-3">
                          <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-3">
                            Collected
                          </p>
                          <p className="mt-1 font-mono text-base font-semibold text-ink tabular-nums">
                            {formatMoney(collected, "PKR")}
                          </p>
                        </div>
                        <div className="rounded-[var(--radius-sm)] border border-line bg-sunken/70 p-3">
                          <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-3">
                            Outstanding
                          </p>
                          <p className="mt-1 font-mono text-base font-semibold text-warn tabular-nums">
                            {formatMoney(outstanding, "PKR")}
                          </p>
                        </div>
                      </div>
                    </div>

                    {paymentDonutSlices.length > 0 && (
                      <div className="border-t border-line pt-4">
                        <p className="mb-3 font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-3">
                          Payment Methods (PKR)
                        </p>
                        <DonutBreakdownChart
                          ariaLabel="Revenue breakdown by payment method"
                          centerLabel="Collected"
                          size={140}
                          thickness={16}
                          slices={paymentDonutSlices}
                        />
                      </div>
                    )}

                    <div className="border-t border-line pt-4">
                      <div className="mb-2 flex items-center justify-between gap-2">
                        <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-3">
                          Wumi processing fee (
                          {(
                            (roleAnalytics?.settlementSummary.take_rate ??
                              metrics?.railsRate ??
                              0.025) * 100
                          ).toFixed(1)}
                          %)
                        </span>

                      </div>
                      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                        <div className="rounded-[var(--radius-sm)] border border-line bg-band/50 p-3">
                          <p className="text-xs text-ink-3">Settled</p>
                          <p className="mt-1 font-mono text-sm font-semibold text-ink tabular-nums">
                            {formatMoney(
                              roleAnalytics?.settlementSummary.settled ?? 0,
                              "PKR",
                            )}
                          </p>
                        </div>
                        <div className="rounded-[var(--radius-sm)] border border-line bg-band/50 p-3">
                          <p className="text-xs text-ink-3">Awaiting a batch</p>
                          <p className="mt-1 font-mono text-sm font-semibold text-ink tabular-nums">
                            {formatMoney(
                              roleAnalytics?.settlementSummary
                                .unbatched_accrued ??
                                metrics?.railsVolume ??
                                0,
                              "PKR",
                            )}
                          </p>
                        </div>
                        <div className="col-span-2 rounded-[var(--radius-sm)] border border-accent-ink/30 bg-accent-surface/40 p-3 sm:col-span-1">
                          <p className="text-xs text-ink-2">Accrued fee</p>
                          <p className="mt-1 font-mono text-sm font-semibold text-accent-ink tabular-nums">
                            {formatMoney(
                              roleAnalytics?.settlementSummary
                                .rails_take_total ??
                                metrics?.railsTake ??
                                0,
                              "PKR",
                            )}
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                </SectionCard>

                <SectionCard
                  title="Laboratory and pharmacy"
                  titleId="diagnostics-safety-heading"
                  description="Released lab reports, dispensed prescriptions, and recorded diagnoses."
                >
                  <div className="space-y-5">
                    <div className="rounded-[var(--radius-sm)] border border-line bg-sunken/60 p-4">
                      <div className="mb-3 flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-tide">
                          <FlaskConical
                            className="h-3.5 w-3.5"
                            aria-hidden="true"
                          />
                          <span>Laboratory</span>
                        </span>
                        <Link
                          href="/lab"
                          className="text-xs font-medium text-accent-ink hover:underline"
                        >
                          Open lab →
                        </Link>
                      </div>
                      <RadialSlaGauge
                        label="Released vs. Pending"
                        completed={labReleased}
                        pending={labPending}

                        tone="tide"
                      />
                    </div>

                    <div className="rounded-[var(--radius-sm)] border border-line bg-sunken/60 p-4">
                      <div className="mb-3 flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-success">
                          <Pill className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Pharmacy</span>
                        </span>
                        <Link
                          href="/pharmacy"
                          className="text-xs font-medium text-accent-ink hover:underline"
                        >
                          Open pharmacy →
                        </Link>
                      </div>
                      <RadialSlaGauge
                        label="Dispensed vs. Pending"
                        completed={rxDispensed}
                        pending={rxPending}

                        tone="success"
                      />
                    </div>

                    {diagnosisDonutSlices.length > 0 && (
                      <div className="border-t border-line pt-4">
                        <p className="mb-3 font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-3">
                          Top Coded ICD-10 Case Mix
                        </p>
                        <DonutBreakdownChart
                          ariaLabel="Top coded ICD-10 diagnoses in window"
                          centerLabel="Coded"
                          size={140}
                          thickness={16}
                          slices={diagnosisDonutSlices}
                        />
                      </div>
                    )}
                  </div>
                </SectionCard>
              </div>
            </MotionEnter>

            <MotionEnter delayMs={180}>
              <GovernanceCard governance={governance} days={days} />
            </MotionEnter>
          </div>
        )
      ) : !roleAnalytics ? (
        <SectionCard noPadding>
          <EmptyState
            icon={<Activity className="h-5 w-5" aria-hidden="true" />}
            title="Role analytics unavailable"
            description="Figures for this department could not be loaded. Try again shortly."
            actionHref="/dashboard"
            actionLabel="Return to default view"
          />
        </SectionCard>
      ) : (
        <div className="space-y-6">
          <MotionEnter delayMs={50}>
            <RoleKpiStrip kpis={roleAnalytics.kpis} />
          </MotionEnter>

          {/* ── DOCTOR VIEW ───────────────────────────────────────────────── */}
          {activeView === "doctor" && (
            <>
              <MotionEnter delayMs={90}>
                <SectionCard
                  title={`Signed and draft visits · ${days} days`}
                  titleId="doctor-encounters-heading"
                  description="Signed clinical notes vs. open in-progress drafts across the selected window."
                  action={
                    <Link
                      href="/worklist"
                      className="inline-flex items-center gap-1 text-xs font-medium text-accent-ink hover:underline"
                    >
                      <span>Open worklist</span>
                      <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  }
                >
                  <GroupedBarChart
                    ariaLabel={`${days}-day clinical encounters: signed notes and open drafts`}
                    data={roleAnalytics.dailySeries.map((d) => ({
                      label: shortDateLabel(d.date),
                      sublabel: d.date,
                      values: { signed: d.primary, drafts: d.secondary },
                    }))}
                    series={[
                      { key: "signed", label: "Signed encounters", tone: "accent" },
                      { key: "drafts", label: "Open drafts", tone: "warn" },
                    ]}
                    height={230}
                  />
                </SectionCard>
              </MotionEnter>

              <MotionEnter delayMs={130}>
                  <SectionCard
                    title="Common diagnoses"
                    titleId="doctor-dx-heading"
                    description="ICD-10 diagnoses recorded during visits in the selected period."
                  >
                    <DonutBreakdownChart
                      ariaLabel="Top coded ICD-10 diagnoses distribution"
                      centerLabel="Diagnoses"
                      slices={diagnosisDonutSlices}
                      emptyLabel="No coded diagnoses recorded in this window."
                    />
                  </SectionCard>
              </MotionEnter>
            </>
          )}

          {/* ── LAB VIEW ──────────────────────────────────────────────────── */}
          {activeView === "lab" && (
            <>
              <MotionEnter delayMs={90}>
                <SectionCard
                  title={`Lab orders and reports · ${days} days`}
                  titleId="lab-volume-heading"
                  description="Orders by placement date and first eligible reports by release date, for orders placed in this period."
                  action={
                    <Link
                      href="/lab"
                      className="inline-flex items-center gap-1 text-xs font-medium text-accent-ink hover:underline"
                    >
                      <span>Open lab inbox</span>
                      <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  }
                >
                  <GroupedBarChart
                    ariaLabel={`${days}-day laboratory volume: reports released and orders placed`}
                    data={roleAnalytics.dailySeries.map((d) => ({
                      label: shortDateLabel(d.date),
                      sublabel: d.date,
                      values: { released: d.primary, ordered: d.secondary },
                    }))}
                    series={[
                      { key: "released", label: "Reports released", tone: "tide" },
                      { key: "ordered", label: "Orders placed", tone: "accent" },
                    ]}
                    height={230}
                  />
                </SectionCard>
              </MotionEnter>

              <MotionEnter delayMs={130}>
                <div className="grid gap-6 lg:grid-cols-2">
                  <SectionCard
                    title="Lab priority and turnaround"
                    titleId="lab-priority-heading"
                    description="Turnaround performance across STAT, urgent, and routine lab requisitions."
                  >
                    <div className="space-y-5">
                      <DonutBreakdownChart
                        ariaLabel="Lab orders by priority level"
                        centerLabel="Orders"
                        slices={labPrioritySlices}
                        emptyLabel="No lab orders in this window."
                      />
                      {roleAnalytics.labPriorities.length > 0 && (
                        <div className="grid gap-3 border-t border-line pt-4 sm:grid-cols-3">
                          {roleAnalytics.labPriorities.map((lp) => {
                            const released = lp.released;
                            const slaPct = percent(lp.within_sla, released);
                            return (
                              <div
                                key={lp.priority}
                                className="rounded-[var(--radius-sm)] border border-line bg-sunken/70 p-3"
                              >
                                <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-3">
                                  {lp.priority}
                                </p>
                                <p className="mt-1 font-mono text-lg font-semibold text-ink tabular-nums">
                                  {released > 0 ? `${slaPct}% on time` : "No eligible releases"}
                                </p>
                                <p className="mt-0.5 font-mono text-[11px] text-ink-3 tabular-nums">
                                  {released > 0 && lp.avg_tat_minutes !== null
                                    ? `${lp.avg_tat_minutes} min average · ${lp.within_sla} of ${released} releases on time`
                                    : `${lp.total} orders placed`}
                                </p>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </SectionCard>

                  <SectionCard
                    title="Most frequently ordered tests"
                    titleId="lab-panels-heading"
                    description="Most frequently ordered laboratory panels in this window."
                  >
                    <RankedBarList
                      items={roleAnalytics.topLabPanels}
                      emptyMessage="No diagnostic panels ordered in this window."
                      tone="tide"
                    />
                  </SectionCard>
                </div>
              </MotionEnter>
            </>
          )}

          {/* ── PHARMACY VIEW ─────────────────────────────────────────────── */}
          {activeView === "pharmacy" && (
            <>
              <MotionEnter delayMs={90}>
                <SectionCard
                  title={`Prescriptions and dispenses · ${days} days`}
                  titleId="pharmacy-volume-heading"
                  description="Completed dispenses compared against routed prescriptions."
                  action={
                    <Link
                      href="/pharmacy"
                      className="inline-flex items-center gap-1 text-xs font-medium text-accent-ink hover:underline"
                    >
                      <span>Open pharmacy</span>
                      <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  }
                >
                  <GroupedBarChart
                    ariaLabel={`${days}-day dispensary throughput: dispenses vs prescriptions routed`}
                    data={roleAnalytics.dailySeries.map((d) => ({
                      label: shortDateLabel(d.date),
                      sublabel: d.date,
                      values: { dispensed: d.primary, routed: d.secondary },
                    }))}
                    series={[
                      { key: "dispensed", label: "Dispensed", tone: "success" },
                      { key: "routed", label: "Prescriptions routed", tone: "tide" },
                    ]}
                    height={230}
                  />
                </SectionCard>
              </MotionEnter>

              <MotionEnter delayMs={130}>
                <div className="grid gap-6 lg:grid-cols-2">
                  <SectionCard
                    title="Dispensing safety"
                    titleId="pharmacy-safety-heading"
                    description="Interaction checks, overrides, blocked prescriptions, and safety holds."
                  >
                    <div className="space-y-5">
                      <DonutBreakdownChart
                        ariaLabel="Pharmacy safety check outcomes"
                        centerLabel="Safety events"
                        slices={pharmacySafetySlices}
                        emptyLabel="No dispensing safety activity in this window."
                      />
                    </div>
                  </SectionCard>

                  <SectionCard
                    title="Top Dispensed Medications"
                    titleId="pharmacy-meds-heading"
                    description="Most frequently dispensed formulary items across the window."
                  >
                    <RankedBarList
                      items={roleAnalytics.topMedications}
                      emptyMessage="No dispensed medications recorded in this window."
                      tone="success"
                    />
                  </SectionCard>
                </div>
              </MotionEnter>
            </>
          )}

          {/* ── FRONT DESK VIEW ───────────────────────────────────────────── */}
          {activeView === "front_desk" && (
            <>
              <MotionEnter delayMs={90}>
                <SectionCard
                  title={`${days}-Day Arrivals & Bookings`}
                  titleId="frontdesk-flow-heading"
                  description="Patients checked in and fulfilled compared against total scheduled slots."
                  action={
                    <Link
                      href="/queue"
                      className="inline-flex items-center gap-1 text-xs font-medium text-accent-ink hover:underline"
                    >
                      <span>Open queue</span>
                      <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  }
                >
                  <GroupedBarChart
                    ariaLabel={`${days}-day front desk arrivals and total appointments`}
                    data={roleAnalytics.dailySeries.map((d) => ({
                      label: shortDateLabel(d.date),
                      sublabel: d.date,
                      values: { arrived: d.primary, total: d.secondary },
                    }))}
                    series={[
                      {
                        key: "arrived",
                        label: "Arrivals & check-ins",
                        tone: "accent",
                      },
                      { key: "total", label: "Total booked", tone: "tide" },
                    ]}
                    height={230}
                  />
                </SectionCard>
              </MotionEnter>

              <MotionEnter delayMs={130}>
                <div className="grid gap-6 lg:grid-cols-2">
                  <SectionCard
                    title="Hourly Arrival Load"
                    titleId="frontdesk-hourly-heading"
                    description={`Peak clinic appointment hours in ${roleAnalytics.timezone}.`}
                  >
                    <AreaLineChart
                      ariaLabel={`Hourly clinic queue distribution in ${roleAnalytics.timezone}`}
                      series={[
                        {
                          id: "hourly",
                          label: "Appointments",
                          tone: "tide",
                          points: roleAnalytics.hourlyQueue.map((h) => ({
                            label: formatHourLabel(h.hour),
                            value: h.count,
                          })),
                        },
                      ]}
                      height={200}
                      emptyLabel="No timed appointments recorded in this window."
                    />
                  </SectionCard>

                  <SectionCard
                    title="Front Desk Attendance & Claim KPIs"
                    titleId="frontdesk-summary-heading"
                    description="Check-in completion, no-show posture, and patient app claim redemptions."
                  >
                    <div className="grid gap-3 sm:grid-cols-2">
                      {roleAnalytics.kpis.map((kpi) => (
                        <div
                          key={kpi.key}
                          className="rounded-[var(--radius-sm)] border border-line bg-sunken/70 p-3.5"
                        >
                          <p className="font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-ink-3">
                            {kpi.label}
                          </p>
                          <p className="mt-1.5 font-mono text-xl font-semibold text-ink tabular-nums">
                            {formatKpiValue(kpi)}
                          </p>
                        </div>
                      ))}
                    </div>
                  </SectionCard>
                </div>
              </MotionEnter>
            </>
          )}

          <MotionEnter delayMs={180}>
            <GovernanceCard governance={governance} days={days} />
          </MotionEnter>
        </div>
      )}
    </div>
  );
}

function GovernanceCard({
  governance,
  days,
}: {
  governance: GovernancePosture;
  days: number;
}) {
  return (
    <SectionCard
      title="Consent and access reviews"
      titleId="governance-heading"
      description="Patient-held consent grants, audited chart reads, emergency break-glass reviews, and write circuit breaker."
      action={
        governance.write_frozen ? (
          <span className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-danger/40 bg-danger-surface px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-[0.06em] text-danger">
            <Lock className="h-3 w-3" aria-hidden="true" />
            <span>Write-Frozen</span>
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-success/35 bg-success-surface px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-[0.06em] text-success">
            <Unlock className="h-3 w-3" aria-hidden="true" />
            <span>Writes Open</span>
          </span>
        )
      }
    >
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <div className="rounded-[var(--radius-sm)] border border-line bg-sunken/70 p-4">
          <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-3">
            Active consents
          </p>
          <p className="mt-1.5 font-mono text-2xl font-semibold text-ink tabular-nums">
            <AnimatedCounter value={governance.active_consents} />
          </p>
          <p className="mt-1 text-xs text-ink-3">
            Live patient-approved grants
          </p>
        </div>

        <div className="rounded-[var(--radius-sm)] border border-line bg-sunken/70 p-4">
          <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-3">
            Audited reads ({days}d)
          </p>
          <p className="mt-1.5 font-mono text-2xl font-semibold text-ink tabular-nums">
            <AnimatedCounter value={governance.audited_reads} />
          </p>
          <p className="mt-1 text-xs text-ink-3">
            Recorded access events
          </p>
        </div>

        <Link
          href="/operations#break-glass-queue"
          className={`group rounded-[var(--radius-sm)] border p-4 transition-colors ${
            governance.break_glass_unreviewed > 0
              ? "border-warn/40 bg-warn-surface/60 hover:bg-warn-surface"
              : "border-line bg-sunken/70 hover:border-line-strong hover:bg-hover/60"
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-3">
              Emergency access reviews
            </p>
            <ShieldAlert
              className={`h-3.5 w-3.5 ${
                governance.break_glass_unreviewed > 0
                  ? "text-warn"
                  : "text-ink-3"
              }`}
              aria-hidden="true"
            />
          </div>
          <p
            className={`mt-1.5 font-mono text-2xl font-semibold tabular-nums ${
              governance.break_glass_unreviewed > 0 ? "text-warn" : "text-ink"
            }`}
          >
            <AnimatedCounter value={governance.break_glass_unreviewed} />
          </p>
          <p className="mt-1 text-xs text-ink-3 group-hover:text-ink">
            {governance.break_glass_unreviewed > 0
              ? `Unreviewed (${governance.break_glass_total} in ${days}d) →`
              : `${governance.break_glass_total} events in ${days}d · All reviewed`}
          </p>
        </Link>

        <div className="rounded-[var(--radius-sm)] border border-line bg-sunken/70 p-4">
          <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-3">
            Open incidents
          </p>
          <p
            className={`mt-1.5 font-mono text-2xl font-semibold tabular-nums ${
              governance.open_incidents > 0 ? "text-warn" : "text-ink"
            }`}
          >
            <AnimatedCounter value={governance.open_incidents} />
          </p>
          <p className="mt-1 text-xs text-ink-3">
            <Link
              href="/operations"
              className="text-accent-ink hover:underline"
            >
              Review operations →
            </Link>
          </p>
        </div>

        <div className="rounded-[var(--radius-sm)] border border-line bg-sunken/70 p-4">
          <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-3">
            Clinical record updates
          </p>
          <div className="mt-2 flex items-center gap-2">
            <ShieldCheck
              className={`h-5 w-5 ${
                governance.write_frozen ? "text-danger" : "text-success"
              }`}
              aria-hidden="true"
            />
            <span className="text-sm font-semibold text-ink">
              {governance.write_frozen ? "Updates paused" : "Updates available"}
            </span>
          </div>
          <p className="mt-1 text-xs text-ink-3">
            {governance.write_frozen
              ? "Reads remain available"
              : "Clinical records can be updated"}
          </p>
        </div>
      </div>
    </SectionCard>
  );
}
