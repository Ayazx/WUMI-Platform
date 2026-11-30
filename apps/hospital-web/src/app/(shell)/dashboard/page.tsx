import Link from "next/link";
import {
  Activity,
  ArrowUpRight,
  Building2,
  FlaskConical,
  Lock,
  Pill,
  ShieldCheck,
  Unlock,
} from "lucide-react";
import { Banner } from "@/components/ui/banner";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { StatGrid, type StatItem } from "@/components/ui/stat-card";
import { refusal } from "@/lib/errors";
import { selectedFacility } from "@/lib/facility-context";
import { formatMoney } from "@/lib/money.mjs";
import { createServerSupabase } from "@/lib/supabase/server";

export const instant = false;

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

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function readNumber(...candidates: unknown[]): number {
  for (const candidate of candidates) {
    if (typeof candidate === "number" && Number.isFinite(candidate)) {
      return candidate;
    }
    if (typeof candidate === "string" && candidate.trim().length > 0) {
      const parsed = Number(candidate);
      if (Number.isFinite(parsed)) return parsed;
    }
  }
  return 0;
}

function readBoolean(...candidates: unknown[]): boolean {
  for (const candidate of candidates) {
    if (typeof candidate === "boolean") return candidate;
  }
  return false;
}

function parseDailyActivity(raw: unknown): DailyActivityPoint[] {
  if (!Array.isArray(raw)) return [];
  const points: DailyActivityPoint[] = [];
  for (const item of raw) {
    const row = asRecord(item);
    if (!row) continue;
    const rawDate =
      (typeof row.date === "string" && row.date) ||
      (typeof row.day === "string" && row.day) ||
      (typeof row.bucket === "string" && row.bucket) ||
      "";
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

  const railsRate =
    readNumber(rails?.rate, root.rails_rate) > 0
      ? readNumber(rails?.rate, root.rails_rate)
      : 0.025;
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

function shortDateLabel(isoDate: string): string {
  const parts = isoDate.slice(0, 10).split("-");
  if (parts.length === 3) {
    return `${parts[1]}/${parts[2]}`;
  }
  return isoDate.slice(0, 5);
}

function percent(part: number, total: number): number {
  if (total <= 0) return 0;
  return Math.min(100, Math.round((part / total) * 100));
}

function RadialRatioGauge({
  label,
  completed,
  pending,
  toneClass,
}: {
  label: string;
  completed: number;
  pending: number;
  toneClass: string;
}) {
  const total = completed + pending;
  const pct = percent(completed, total);
  const radius = 34;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - pct / 100);

  return (
    <div className="flex items-center gap-4">
      <div className="relative h-20 w-20 shrink-0">
        <svg
          viewBox="0 0 88 88"
          className="h-full w-full -rotate-90"
          role="img"
          aria-label={`${label}: ${pct}% complete (${completed} completed, ${pending} pending)`}
        >
          <title>{`${label}: ${pct}% (${completed} of ${total})`}</title>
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
            className={`stroke-current ${toneClass}`}
          />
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
        <p className="text-xs text-ink-4 tabular-nums">
          {total > 0 ? `${total} total orders in window` : "No orders in window"}
        </p>
      </div>
    </div>
  );
}

function DailyActivityChart({
  points,
}: {
  points: readonly DailyActivityPoint[];
}) {
  const totalAppointments = points.reduce((sum, p) => sum + p.appointments, 0);
  const totalEncounters = points.reduce((sum, p) => sum + p.encounters, 0);
  const maxVal = Math.max(
    1,
    ...points.map((p) => Math.max(p.appointments, p.encounters)),
  );
  const yCeiling = Math.max(4, Math.ceil(maxVal / 4) * 4);

  const width = 640;
  const height = 220;
  const padLeft = 36;
  const padRight = 16;
  const padTop = 18;
  const padBottom = 34;
  const plotWidth = width - padLeft - padRight;
  const plotHeight = height - padTop - padBottom;
  const slotWidth = plotWidth / Math.max(points.length, 1);
  const barWidth = Math.max(4, Math.min(14, (slotWidth - 8) / 2));

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((ratio) => ({
    value: Math.round(yCeiling * ratio),
    y: padTop + plotHeight * (1 - ratio),
  }));

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-4 text-xs">
          <span className="inline-flex items-center gap-2 text-ink-2">
            <span
              aria-hidden="true"
              className="h-2.5 w-2.5 rounded-[2px] bg-tide"
            />
            <span>Appointments</span>
            <strong className="font-mono font-semibold text-ink tabular-nums">
              {totalAppointments}
            </strong>
          </span>
          <span className="inline-flex items-center gap-2 text-ink-2">
            <span
              aria-hidden="true"
              className="h-2.5 w-2.5 rounded-[2px] bg-accent-ink"
            />
            <span>Encounters</span>
            <strong className="font-mono font-semibold text-ink tabular-nums">
              {totalEncounters}
            </strong>
          </span>
        </div>
        <span className="font-mono text-[11px] text-ink-4 tabular-nums">
          Peak {maxVal}/day · {points.length}d series
        </span>
      </div>

      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="h-56 w-full min-w-[320px]"
          role="img"
          aria-label={`14-day patient flow and encounters chart: ${totalAppointments} appointments and ${totalEncounters} encounters`}
        >
          <title>
            14-Day Patient Flow &amp; Clinical Encounters ({totalAppointments}{" "}
            appointments, {totalEncounters} encounters)
          </title>

          {yTicks.map((tick) => (
            <g key={tick.value}>
              <line
                x1={padLeft}
                x2={width - padRight}
                y1={tick.y}
                y2={tick.y}
                strokeWidth="1"
                strokeDasharray={tick.value === 0 ? undefined : "3 3"}
                className="stroke-current text-line"
              />
              <text
                x={padLeft - 8}
                y={tick.y + 3}
                textAnchor="end"
                className="fill-current font-mono text-[10px] text-ink-4"
              >
                {tick.value}
              </text>
            </g>
          ))}

          {points.map((point, index) => {
            const slotX = padLeft + index * slotWidth;
            const groupWidth = barWidth * 2 + 2;
            const groupStartX = slotX + (slotWidth - groupWidth) / 2;

            const apptHeight = (point.appointments / yCeiling) * plotHeight;
            const encHeight = (point.encounters / yCeiling) * plotHeight;
            const apptY = padTop + plotHeight - apptHeight;
            const encY = padTop + plotHeight - encHeight;
            const showLabel =
              points.length <= 8 || index % 2 === 0 || index === points.length - 1;

            return (
              <g key={`${point.date}-${index}`}>
                <rect
                  x={groupStartX}
                  y={apptY}
                  width={barWidth}
                  height={Math.max(apptHeight, point.appointments > 0 ? 2 : 0)}
                  rx="2"
                  className="fill-current text-tide"
                >
                  <title>
                    {`${point.date}: ${point.appointments} appointment${point.appointments === 1 ? "" : "s"}`}
                  </title>
                </rect>
                <rect
                  x={groupStartX + barWidth + 2}
                  y={encY}
                  width={barWidth}
                  height={Math.max(encHeight, point.encounters > 0 ? 2 : 0)}
                  rx="2"
                  className="fill-current text-accent-ink"
                >
                  <title>
                    {`${point.date}: ${point.encounters} encounter${point.encounters === 1 ? "" : "s"}`}
                  </title>
                </rect>
                {showLabel && (
                  <text
                    x={slotX + slotWidth / 2}
                    y={height - 10}
                    textAnchor="middle"
                    className="fill-current font-mono text-[10px] text-ink-3"
                  >
                    {shortDateLabel(point.date)}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}

export default async function DashboardPage() {
  const supabase = await createServerSupabase();
  const facility = await selectedFacility(supabase);

  const metricsRes = facility
    ? await supabase.rpc("api_get_facility_dashboard_metrics", {
        p_organization_id: facility.id,
        p_days: 14,
      })
    : { data: null, error: null };

  const metrics = !metricsRes.error ? parseDashboardMetrics(metricsRes.data) : null;

  const billed = metrics?.totalBilled ?? 0;
  const collected = metrics?.totalCollected ?? 0;
  const outstanding = metrics?.totalOutstanding ?? 0;
  const collectionPct = percent(collected, billed || collected + outstanding);

  const labTotal = (metrics?.labReleased ?? 0) + (metrics?.labPending ?? 0);
  const rxTotal = (metrics?.rxDispensed ?? 0) + (metrics?.rxPending ?? 0);
  const completedDiagnostics =
    (metrics?.labReleased ?? 0) + (metrics?.rxDispensed ?? 0);

  const stats: StatItem[] = metrics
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
          value: metrics.activeConsents,
          detail: `${metrics.auditedReads} audited reads (${metrics.windowDays}d)`,
          href: "/operations",
        },
        {
          label: "Lab & Rx throughput",
          value: completedDiagnostics,
          detail: `${metrics.labReleased}/${labTotal} labs · ${metrics.rxDispensed}/${rxTotal} Rx`,
          href: "/lab",
        },
        {
          label: "Governance status",
          value: metrics.writeFrozen
            ? "Frozen"
            : metrics.openIncidents > 0
              ? `${metrics.openIncidents} open`
              : "Nominal",
          detail: metrics.writeFrozen
            ? "Clinical writes paused"
            : metrics.openIncidents > 0
              ? "Open operational incidents"
              : "Writes open · 0 incidents",
          href: "/operations",
          tone: metrics.writeFrozen
            ? "danger"
            : metrics.openIncidents > 0
              ? "warn"
              : "default",
        },
      ]
    : [];

  return (
    <div>
      <PageHeader
        kicker="Executive Telemetry"
        title="Executive dashboard"
        subtitle={
          facility
            ? `${facility.name} · 14-day clinical throughput, revenue rails, diagnostics turnaround, and audit governance.`
            : "Select an active facility to view executive telemetry."
        }
        actions={
          facility ? (
            <>
              <Link
                href="/billing"
                className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-line-strong bg-raised px-3 py-1.5 text-xs font-semibold text-ink-2 transition-colors hover:bg-hover hover:text-ink"
              >
                <span>Billing</span>
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
              <Link
                href="/operations"
                className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-line-strong bg-raised px-3 py-1.5 text-xs font-semibold text-ink-2 transition-colors hover:bg-hover hover:text-ink"
              >
                <span>Operations</span>
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </>
          ) : undefined
        }
      />

      {metricsRes.error && (
        <Banner tone="danger">{refusal(metricsRes.error.message)}</Banner>
      )}

      {!facility ? (
        <SectionCard noPadding>
          <EmptyState
            icon={<Building2 className="h-5 w-5" aria-hidden="true" />}
            title="No active facility selected"
            description="Choose a facility from the switcher above to load executive metrics and clinical throughput charts."
          />
        </SectionCard>
      ) : !metrics ? (
        <SectionCard noPadding>
          <EmptyState
            icon={<Activity className="h-5 w-5" aria-hidden="true" />}
            title="Executive metrics unavailable"
            description="Telemetry could not be loaded for this facility right now. Verify your facility permissions or try again shortly."
            actionHref="/"
            actionLabel="Return to overview"
          />
        </SectionCard>
      ) : (
        <>
          <StatGrid items={stats} />

          <div className="mb-6">
            <SectionCard
              title="14-Day Patient Flow & Encounters"
              titleId="daily-activity-heading"
              description="Daily scheduled appointments compared against completed clinical encounters."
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
              {metrics.dailyActivity.length === 0 ? (
                <EmptyState
                  icon={<Activity className="h-5 w-5" aria-hidden="true" />}
                  title="No daily activity recorded"
                  description="Appointments and encounters over the last 14 days will populate this chart automatically."
                />
              ) : (
                <DailyActivityChart points={metrics.dailyActivity} />
              )}
            </SectionCard>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <SectionCard
              title="Revenue & Rails Breakdown"
              titleId="revenue-rails-heading"
              description="Invoice collections vs. open balances and accrued Wumi Rails take."
              action={
                <Link
                  href="/rails"
                  className="inline-flex items-center gap-1 text-xs font-medium text-accent-ink hover:underline"
                >
                  <span>Rails ledger</span>
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              }
            >
              <div className="space-y-5">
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
                    viewBox="0 0 400 14"
                    className="h-3.5 w-full overflow-hidden rounded-full"
                    role="img"
                    aria-label={`Collected ${formatMoney(collected, "PKR")} of ${formatMoney(billed, "PKR")} billed (${collectionPct}%)`}
                  >
                    <title>
                      {`Collected ${formatMoney(collected, "PKR")} · Outstanding ${formatMoney(outstanding, "PKR")}`}
                    </title>
                    <rect
                      x="0"
                      y="0"
                      width="400"
                      height="14"
                      rx="7"
                      className="fill-current text-sunken"
                    />
                    <rect
                      x="0"
                      y="0"
                      width={Math.max(0, Math.min(400, (collectionPct / 100) * 400))}
                      height="14"
                      rx="7"
                      className="fill-current text-accent-ink"
                    />
                  </svg>
                  <div className="mt-3 grid grid-cols-2 gap-3">
                    <div className="rounded-[var(--radius-sm)] border border-line bg-sunken/70 p-3">
                      <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-4">
                        Collected
                      </p>
                      <p className="mt-1 font-mono text-base font-semibold text-ink tabular-nums">
                        {formatMoney(collected, "PKR")}
                      </p>
                    </div>
                    <div className="rounded-[var(--radius-sm)] border border-line bg-sunken/70 p-3">
                      <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-4">
                        Outstanding
                      </p>
                      <p className="mt-1 font-mono text-base font-semibold text-warn tabular-nums">
                        {formatMoney(outstanding, "PKR")}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="border-t border-line pt-4">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-3">
                      Payment Rails ({(metrics.railsRate * 100).toFixed(1)}% take)
                    </span>
                    <span className="font-mono text-xs text-tide tabular-nums">
                      Immutable ledger
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="rounded-[var(--radius-sm)] border border-line bg-band/50 p-3">
                      <p className="text-xs text-ink-3">Rails volume</p>
                      <p className="mt-1 font-mono text-base font-semibold text-ink tabular-nums">
                        {formatMoney(metrics.railsVolume, "PKR")}
                      </p>
                    </div>
                    <div className="rounded-[var(--radius-sm)] border border-accent-ink/30 bg-accent-surface/40 p-3">
                      <p className="text-xs text-ink-2">Accrued take</p>
                      <p className="mt-1 font-mono text-base font-semibold text-accent-ink tabular-nums">
                        {formatMoney(metrics.railsTake, "PKR")}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </SectionCard>

            <SectionCard
              title="Diagnostics & Clinical Safety"
              titleId="diagnostics-safety-heading"
              description="Laboratory result release ratio and pharmacy prescription fulfillment."
            >
              <div className="space-y-5">
                <div className="rounded-[var(--radius-sm)] border border-line bg-sunken/60 p-4">
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-tide">
                      <FlaskConical className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Laboratory</span>
                    </span>
                    <Link
                      href="/lab"
                      className="text-xs font-medium text-accent-ink hover:underline"
                    >
                      Open lab →
                    </Link>
                  </div>
                  <RadialRatioGauge
                    label="Released vs. Pending"
                    completed={metrics.labReleased}
                    pending={metrics.labPending}
                    toneClass="text-tide"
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
                  <RadialRatioGauge
                    label="Dispensed vs. Pending"
                    completed={metrics.rxDispensed}
                    pending={metrics.rxPending}
                    toneClass="text-success"
                  />
                </div>
              </div>
            </SectionCard>
          </div>

          <div className="mt-6">
            <SectionCard
              title="Consent & Audit Governance"
              titleId="governance-heading"
              description="Patient-held consent grants, audited chart reads, incident posture, and write circuit breaker."
              action={
                metrics.writeFrozen ? (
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
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-[var(--radius-sm)] border border-line bg-sunken/70 p-4">
                  <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-4">
                    Active consents
                  </p>
                  <p className="mt-1.5 font-mono text-2xl font-semibold text-ink tabular-nums">
                    {metrics.activeConsents}
                  </p>
                  <p className="mt-1 text-xs text-ink-3">
                    Patient-authorized grants
                  </p>
                </div>

                <div className="rounded-[var(--radius-sm)] border border-line bg-sunken/70 p-4">
                  <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-4">
                    Audited reads ({metrics.windowDays}d)
                  </p>
                  <p className="mt-1.5 font-mono text-2xl font-semibold text-tide tabular-nums">
                    {metrics.auditedReads}
                  </p>
                  <p className="mt-1 text-xs text-ink-3">
                    Logged chart accesses
                  </p>
                </div>

                <div className="rounded-[var(--radius-sm)] border border-line bg-sunken/70 p-4">
                  <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-4">
                    Open incidents
                  </p>
                  <p
                    className={`mt-1.5 font-mono text-2xl font-semibold tabular-nums ${
                      metrics.openIncidents > 0 ? "text-warn" : "text-ink"
                    }`}
                  >
                    {metrics.openIncidents}
                  </p>
                  <p className="mt-1 text-xs text-ink-3">
                    {metrics.openIncidents > 0
                      ? "Requires triage in Operations"
                      : "All incidents resolved"}
                  </p>
                </div>

                <div className="flex flex-col justify-between rounded-[var(--radius-sm)] border border-line bg-sunken/70 p-4">
                  <div>
                    <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-4">
                      Write circuit breaker
                    </p>
                    <p className="mt-1.5 inline-flex items-center gap-1.5 text-sm font-semibold text-ink">
                      <ShieldCheck
                        className={`h-4 w-4 ${
                          metrics.writeFrozen ? "text-danger" : "text-success"
                        }`}
                        aria-hidden="true"
                      />
                      <span>
                        {metrics.writeFrozen
                          ? "Writes suspended"
                          : "Normal operation"}
                      </span>
                    </p>
                  </div>
                  <Link
                    href="/operations"
                    className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-accent-ink hover:underline"
                  >
                    <span>Manage governance</span>
                    <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </div>
              </div>
            </SectionCard>
          </div>
        </>
      )}
    </div>
  );
}
