import Link from "next/link";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  FileText,
  FlaskConical,
} from "lucide-react";
import { createServerSupabase } from "@/lib/supabase/server";
import { InboxRefresh } from "@/components/inbox-refresh";
import { Banner } from "@/components/ui/banner";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { StatGrid, type StatItem } from "@/components/ui/stat-card";
import { StatusBadge } from "@/components/ui/status-badge";
import { SubmitButton } from "@/components/ui/submit-button";
import { refusal } from "@/lib/errors";
import { acceptOrder } from "./actions";

export const instant = false;

type Order = {
  id: string;
  status: string;
  accepted: boolean;
  priority: string;
  code_code: string;
  code_display: string;
  authored_on: string;
  patient_app_id: string;
};

type LabReport = {
  id: string;
  service_request_id: string;
  patient_app_id: string;
  status: string;
  code_system: string | null;
  code_code: string | null;
  code_display: string | null;
  priority: string | null;
  issued_at: string | null;
  updated_at: string | null;
};

type TatTone = "danger" | "warn" | "default";

type TatInfo = {
  label: string;
  tone: TatTone;
  minutes: number;
};

function formatTat(
  authoredOn: string,
  endIso?: string | null,
  priority?: string | null,
): TatInfo | null {
  const startMs = Date.parse(authoredOn);
  const endMs = endIso ? Date.parse(endIso) : Date.now();
  if (Number.isNaN(startMs) || Number.isNaN(endMs)) return null;

  const totalMinutes = Math.max(0, Math.floor((endMs - startMs) / 60_000));
  let label: string;
  if (totalMinutes < 1) {
    label = "<1m";
  } else if (totalMinutes < 60) {
    label = `${totalMinutes}m`;
  } else if (totalMinutes < 1440) {
    const hours = Math.floor(totalMinutes / 60);
    const mins = totalMinutes % 60;
    label = mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
  } else {
    const days = Math.floor(totalMinutes / 1440);
    const hours = Math.floor((totalMinutes % 1440) / 60);
    label = hours > 0 ? `${days}d ${hours}h` : `${days}d`;
  }

  const normalizedPriority = (priority ?? "routine").toLowerCase();
  let tone: TatTone = "default";
  if (normalizedPriority === "stat" || normalizedPriority === "urgent") {
    if (totalMinutes > 60) tone = "danger";
    else if (totalMinutes >= 40) tone = "warn";
  } else if (normalizedPriority === "asap") {
    if (totalMinutes > 240) tone = "danger";
    else if (totalMinutes >= 150) tone = "warn";
  } else {
    if (totalMinutes > 1440) tone = "danger";
    else if (totalMinutes >= 1080) tone = "warn";
  }

  return { label, tone, minutes: totalMinutes };
}

function tatBadgeClass(tone: TatTone): string {
  if (tone === "danger") {
    return "border-danger/45 bg-danger-surface text-danger";
  }
  if (tone === "warn") {
    return "border-warn/45 bg-warn-surface text-warn";
  }
  return "border-line-strong bg-raised text-ink-2";
}

function isCriticalPriority(priority: string | null | undefined): boolean {
  const normalized = (priority ?? "").toLowerCase();
  return normalized === "stat" || normalized === "urgent";
}

function isAsapPriority(priority: string | null | undefined): boolean {
  return (priority ?? "").toLowerCase() === "asap";
}

function reportStatusMeta(status: string): {
  label: string;
  badgeClass: string;
} {
  const normalized = status.toLowerCase();
  if (["final", "amended", "corrected", "appended"].includes(normalized)) {
    return {
      label: normalized === "final" ? "Final" : status,
      badgeClass: "border-success/35 bg-success-surface text-success",
    };
  }
  if (normalized === "preliminary") {
    return {
      label: "Preliminary",
      badgeClass: "border-warn/35 bg-warn-surface text-warn",
    };
  }
  return {
    label: normalized === "registered" || normalized === "partial" ? "Draft" : status,
    badgeClass: "border-line-strong bg-raised text-ink-3",
  };
}

function formatReportTimestamp(iso: string | null): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

function priorityBadgeClass(priority: string): string {
  const normalized = priority.toLowerCase();
  if (normalized === "stat" || normalized === "urgent") {
    return "border-danger/40 bg-danger-surface text-danger";
  }
  if (normalized === "asap") {
    return "border-warn/40 bg-warn-surface text-warn";
  }
  return "border-line-strong bg-raised text-ink-3";
}

export default async function LabPage({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string; err?: string }>;
}) {
  const sp = await searchParams;
  const supabase = await createServerSupabase();
  const [
    { data, error },
    { data: resultsData, error: resultsError },
    { data: pollSeconds },
  ] = await Promise.all([
    supabase.rpc("api_get_lab_inbox", {}),
    supabase.rpc("api_get_lab_results", {
      p_status_filter: null,
      p_limit: 20,
      p_offset: 0,
    }),
    supabase.rpc("inbox_poll_interval_seconds"),
  ]);

  const pollInterval = Number(pollSeconds ?? 30);
  const orders = (data ?? []) as Order[];
  const orderById = new Map(orders.map((o) => [o.id, o]));
  const reports = Array.isArray(resultsData) ? (resultsData as LabReport[]) : [];
  const waiting = orders.filter((o) => !o.accepted).length;
  const inProgress = orders.filter((o) => o.accepted).length;
  const urgentCount = orders.filter((o) => {
    const p = o.priority.toLowerCase();
    return p === "stat" || p === "urgent" || p === "asap";
  }).length;

  const stats: StatItem[] = [
    {
      label: "Unclaimed orders",
      value: waiting,
      detail: "Waiting to be accepted",
      tone: waiting > 0 ? "warn" : "default",
    },
    {
      label: "In progress",
      value: inProgress,
      detail: "Claimed for result entry",
      tone: inProgress > 0 ? "accent" : "default",
    },
    {
      label: "Priority / stat",
      value: urgentCount,
      detail: "Urgent or ASAP requests",
      tone: urgentCount > 0 ? "danger" : "default",
    },
    {
      label: "Total in inbox",
      value: orders.length,
      detail: "Active routed orders",
      tone: "default",
    },
  ];

  return (
    <div>
      <InboxRefresh intervalSeconds={pollInterval} />

      <PageHeader
        kicker="Diagnostics · Lab Workbench"
        title="Lab inbox"
        subtitle={`${waiting} waiting to be claimed · ${orders.length} in the inbox`}
        actions={
          <span className="inline-flex items-center gap-2 rounded-[var(--radius-sm)] border border-line bg-raised px-3 py-1.5 font-mono text-[11px] text-ink-3">
            <span
              aria-hidden="true"
              className="h-1.5 w-1.5 rounded-full bg-tide"
            />
            <span>Live · {pollInterval}s</span>
          </span>
        }
      />

      <StatGrid items={stats} />

      {(sp.ok || sp.err || error) && (
        <Banner tone={sp.err || error ? "danger" : "success"}>
          {sp.err
            ? refusal(sp.err)
            : error
              ? refusal(error.message)
              : sp.ok === "released"
                ? "Report released."
                : sp.ok === "held"
                  ? "Order placed on hold."
                  : sp.ok === "rejected"
                    ? "Order rejected."
                    : "Order claimed."}
        </Banner>
      )}

      <SectionCard
        title="Routed diagnostic orders"
        titleId="lab-orders-heading"
        description="Accept an order to unlock result entry, enter analyte values, and sign with your password to release."
        noPadding
      >
        {orders.length === 0 ? (
          <EmptyState
            icon={<FlaskConical className="h-5 w-5" aria-hidden="true" />}
            title="No orders routed to this lab"
            description="Diagnostic orders sent by ordering clinicians will appear here automatically."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-line bg-band/50 font-mono text-[11px] uppercase tracking-[0.08em] text-ink-3">
                <tr>
                  <th className="px-4 py-3 font-semibold">Patient</th>
                  <th className="px-4 py-3 font-semibold">Test &amp; LOINC</th>
                  <th className="px-4 py-3 font-semibold">Priority</th>
                  <th className="px-4 py-3 font-semibold">TAT</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 text-right font-semibold">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {orders.map((o) => {
                  const tat = formatTat(o.authored_on, null, o.priority);
                  const criticalPriority = isCriticalPriority(o.priority);
                  const asapPriority = isAsapPriority(o.priority);
                  return (
                    <tr
                      key={o.id}
                      className={`transition-colors ${
                        criticalPriority
                          ? "bg-danger-surface/10 hover:bg-danger-surface/20"
                          : "hover:bg-hover/60"
                      }`}
                    >
                      <td className="px-4 py-3 font-mono text-xs font-medium text-ink tabular-nums">
                        {o.patient_app_id}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <FlaskConical
                            className={`h-3.5 w-3.5 shrink-0 ${
                              criticalPriority ? "text-danger" : "text-ink-4"
                            }`}
                            aria-hidden="true"
                          />
                          <span className="font-medium text-ink">
                            {o.code_display}
                          </span>
                          <span className="rounded-[var(--radius-sm)] border border-line bg-sunken px-1.5 py-0.5 font-mono text-[11px] text-ink-3">
                            {o.code_code}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`inline-flex items-center gap-1 rounded-[var(--radius-sm)] border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.06em] ${priorityBadgeClass(o.priority)}`}
                          >
                            {(criticalPriority || asapPriority) && (
                              <AlertTriangle
                                className="h-3 w-3 shrink-0"
                                aria-hidden="true"
                              />
                            )}
                            <span>{o.priority}</span>
                          </span>
                          {criticalPriority && (
                            <span className="inline-flex items-center rounded-[var(--radius-sm)] border border-danger/35 bg-raised px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.05em] text-danger">
                              Critical escalation
                            </span>
                          )}
                          {asapPriority && (
                            <span className="inline-flex items-center rounded-[var(--radius-sm)] border border-warn/35 bg-raised px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.05em] text-warn">
                              Priority
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        {tat ? (
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums ${tatBadgeClass(tat.tone)}`}
                          >
                            <Clock
                              className="h-3 w-3 shrink-0"
                              aria-hidden="true"
                            />
                            <span>{tat.label}</span>
                          </span>
                        ) : (
                          <span className="font-mono text-xs text-ink-4">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge
                          status={o.accepted ? "claimed" : o.status}
                        />
                      </td>
                      <td className="px-4 py-3 text-right">
                        {o.accepted ? (
                          <Link
                            href={`/lab/${o.id}`}
                            className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-line-strong bg-raised px-3 py-1.5 text-xs font-semibold text-ink transition-colors hover:border-accent-ink/50 hover:bg-hover"
                          >
                            <FileText
                              className="h-3.5 w-3.5 text-accent-ink"
                              aria-hidden="true"
                            />
                            <span>Enter results</span>
                          </Link>
                        ) : (
                          <form action={acceptOrder} className="inline-block">
                            <input type="hidden" name="orderId" value={o.id} />
                            <SubmitButton className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] bg-accent px-3 py-1.5 text-xs font-semibold hover:bg-accent-hover">
                              <CheckCircle2
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                              />
                              <span>Accept</span>
                            </SubmitButton>
                          </form>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>

      <div className="mt-6">
        <SectionCard
          title="Recent & Released Lab Reports"
          titleId="lab-reports-heading"
          description="Diagnostic reports created or released by this lab, ordered by most recently updated."
          noPadding
        >
          {resultsError ? (
            <div className="p-4">
              <Banner tone="danger">{refusal(resultsError.message)}</Banner>
            </div>
          ) : reports.length === 0 ? (
            <EmptyState
              icon={<FileText className="h-5 w-5" aria-hidden="true" />}
              title="No recent lab reports"
              description="Draft, preliminary, and released reports for this laboratory will appear here."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-line bg-band/50 font-mono text-[11px] uppercase tracking-[0.08em] text-ink-3">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Patient</th>
                    <th className="px-4 py-3 font-semibold">Test</th>
                    <th className="px-4 py-3 font-semibold">Status</th>
                    <th className="px-4 py-3 font-semibold">Turnaround</th>
                    <th className="px-4 py-3 text-right font-semibold">
                      Timestamp
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {reports.map((report) => {
                    const statusMeta = reportStatusMeta(report.status);
                    const criticalReport = isCriticalPriority(report.priority);
                    const matchingOrder = orderById.get(
                      report.service_request_id,
                    );
                    const reportTimestamp =
                      report.issued_at ?? report.updated_at;
                    const reportTat = matchingOrder?.authored_on
                      ? formatTat(
                          matchingOrder.authored_on,
                          reportTimestamp,
                          report.priority,
                        )
                      : reportTimestamp
                        ? formatTat(reportTimestamp, null, "routine")
                        : null;
                    const isElapsedAge = !matchingOrder?.authored_on;

                    return (
                      <tr
                        key={report.id}
                        className={`transition-colors ${
                          criticalReport
                            ? "bg-danger-surface/10 hover:bg-danger-surface/20"
                            : "hover:bg-hover/60"
                        }`}
                      >
                        <td className="px-4 py-3 font-mono text-xs font-medium text-ink tabular-nums">
                          {report.patient_app_id}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap items-center gap-2">
                            <FileText
                              className="h-3.5 w-3.5 shrink-0 text-ink-4"
                              aria-hidden="true"
                            />
                            <span className="font-medium text-ink">
                              {report.code_display ?? report.code_code ?? "—"}
                            </span>
                            {report.code_code && (
                              <span className="rounded-[var(--radius-sm)] border border-line bg-sunken px-1.5 py-0.5 font-mono text-[11px] text-ink-3">
                                {report.code_code}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {criticalReport && (
                              <span className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] border border-danger/45 bg-danger-surface px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.06em] text-danger">
                                <AlertTriangle
                                  className="h-3 w-3 shrink-0"
                                  aria-hidden="true"
                                />
                                <span>Critical</span>
                              </span>
                            )}
                            <span
                              className={`inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.06em] ${statusMeta.badgeClass}`}
                            >
                              <span
                                aria-hidden="true"
                                className="h-1.5 w-1.5 shrink-0 rounded-full bg-current"
                              />
                              <span>{statusMeta.label}</span>
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          {reportTat ? (
                            <span
                              className={`inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums ${
                                isElapsedAge
                                  ? tatBadgeClass("default")
                                  : tatBadgeClass(reportTat.tone)
                              }`}
                            >
                              <Clock
                                className="h-3 w-3 shrink-0"
                                aria-hidden="true"
                              />
                              <span>
                                {isElapsedAge
                                  ? `${reportTat.label} ago`
                                  : reportTat.label}
                              </span>
                            </span>
                          ) : (
                            <span className="font-mono text-xs text-ink-4">
                              —
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-xs text-ink-3 tabular-nums">
                          {formatReportTimestamp(reportTimestamp)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </SectionCard>
      </div>
    </div>
  );
}
