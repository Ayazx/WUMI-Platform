import Link from "next/link";
import {
  CheckCircle2,
  FileText,
  FlaskConical,
} from "lucide-react";
import { createServerSupabase } from "@/lib/supabase/server";
import { InboxRefresh } from "@/components/inbox-refresh";
import { Banner } from "@/components/ui/banner";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { selectedFacility } from "@/lib/facility-context";
import { WaveTenLinks } from "@/components/command-palette";
import { QueueViewLinks } from "@/components/queue-view-links";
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

function isUrgentPriority(priority: string | null | undefined): boolean {
  const normalized = (priority ?? "").toLowerCase();
  return normalized === "stat" || normalized === "urgent";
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
    day: "2-digit", month: "short", year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "UTC",
    timeZoneName: "short",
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
  searchParams: Promise<{ ok?: string; err?: string; view?: string; page?: string }>;
}) {
  const sp = await searchParams;
  const requestedPage = Number(sp.page ?? 1);
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 && requestedPage <= 100000 ? requestedPage : 1;
  const pageSize = 20;
  const supabase = await createServerSupabase();
  const [
    { data, error },
    { data: resultsData, error: resultsError },
    { data: pollSeconds },
    governance,
  ] = await Promise.all([
    supabase.rpc("api_get_lab_inbox", {}),
    supabase.rpc("api_get_lab_results", {
      p_status_filter: null,
      p_limit: pageSize,
      p_offset: (page - 1) * pageSize,
    }),
    supabase.rpc("inbox_poll_interval_seconds"),
    selectedFacility(supabase).then(facility => facility ? supabase.rpc("api_has_permission", {
      p_facility_id: facility.id,
      p_permission: "lab.specimen.manage",
    }) : null),
  ]);

  const pollInterval = Number(pollSeconds ?? 30);
  const orders = (data ?? []) as Order[];
  const orderById = new Map(orders.map((o) => [o.id, o]));
  const reports = Array.isArray(resultsData) ? (resultsData as LabReport[]) : [];
  const waiting = orders.filter((o) => !o.accepted).length;
  const inProgress = orders.filter((o) => o.accepted).length;
  const view = sp.view === "history" || sp.view === "progress" || sp.view === "claim"
    ? sp.view
    : sp.ok === "accepted" || (waiting === 0 && inProgress > 0) ? "progress" : "claim";
  const visibleOrders = orders.filter((order) => view === "claim" ? !order.accepted : order.accepted);
  const orderState = sp.ok === "released" ? "Report released."
    : sp.ok === "held" ? "Order placed on hold."
    : sp.ok === "rejected" ? "Order rejected."
    : sp.ok === "accepted" || sp.ok === "claimed" ? "Order claimed." : "Lab order updated.";

  return (
    <div>
      <InboxRefresh intervalSeconds={pollInterval} />
      <PageHeader title="Lab orders" subtitle="Claim a test, enter results, or open a report." />
      {!governance?.error && governance?.data === true && <WaveTenLinks destinations={["catalog", "amendments"]} />}
      <QueueViewLinks label="Lab work queues" views={[
        { label: "To claim", count: error ? undefined : waiting, href: "/lab?view=claim", selected: view === "claim" },
        { label: "In progress", count: error ? undefined : inProgress, href: "/lab?view=progress", selected: view === "progress" },
        { label: "Report history", href: "/lab?view=history", selected: view === "history" },
      ]} />
      {sp.err ? <Banner tone="danger">{refusal(sp.err)}</Banner> : sp.ok && <Banner>{orderState}</Banner>}

      {view === "history" ? (
        <SectionCard title="Report history" titleId="lab-reports-heading" noPadding>
          {resultsError ? <div className="p-4"><Banner tone="danger">{refusal(resultsError.message)}</Banner></div>
            : reports.length === 0 ? <EmptyState icon={<FileText aria-hidden="true" />} title="No reports on this page"
                description="Saved and released reports from this lab appear here." />
            : <ul className="divide-y divide-line">
                {reports.map((report) => {
                  const status = reportStatusMeta(report.status);
                  const order = orderById.get(report.service_request_id);
                  const reportTime = report.issued_at ?? report.updated_at;
                  const duration = order?.authored_on && reportTime
                    ? formatTat(order.authored_on, reportTime, report.priority) : null;
                  return (
                    <li key={report.id} className="grid items-center gap-3 p-4 sm:grid-cols-[minmax(0,1fr)_auto]">
                      <div className="min-w-0 space-y-1">
                        <p className="break-words font-semibold text-ink">{report.code_display ?? report.code_code ?? "Lab report"}</p>
                        <p className="text-sm text-ink-2">Patient <span className="font-mono">{report.patient_app_id}</span></p>
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className={`rounded border px-2 py-0.5 ${status.badgeClass}`}>{status.label}</span>
                          {isUrgentPriority(report.priority) && <span className="text-warn">{report.priority?.toLowerCase() === "stat" ? "STAT order" : "Urgent order"}</span>}
                          {reportTime && <span className="text-ink-3">{report.issued_at ? "Issued" : "Updated"} {formatReportTimestamp(reportTime)}</span>}
                          {duration && <span className="text-ink-3">Time from order {duration.label}</span>}
                        </div>
                      </div>
                      {report.service_request_id && <Link href={`/lab/${report.service_request_id}`}
                        className="w-fit rounded-[var(--radius-sm)] border border-line-strong px-3 py-2 text-sm font-semibold text-ink hover:bg-hover">
                        View report<span className="sr-only"> for {report.patient_app_id}</span>
                      </Link>}
                    </li>
                  );
                })}
              </ul>}
          {!resultsError && (page > 1 || reports.length === pageSize) &&
            <nav aria-label="Report history pages" className="flex gap-4 border-t border-line p-4 text-sm text-accent-ink">
              {page > 1 && <Link href={`/lab?view=history&page=${page-1}`}>Newer reports</Link>}
              {reports.length === pageSize && <Link href={`/lab?view=history&page=${page+1}`}>Older reports</Link>}
            </nav>}
        </SectionCard>
      ) : (
        <SectionCard title={view === "claim" ? "Orders to claim" : "Claimed orders"} titleId="lab-orders-heading" noPadding>
          {error ? <div className="p-4"><Banner tone="danger">{refusal(error.message)}</Banner></div>
            : visibleOrders.length === 0 ? <EmptyState icon={<FlaskConical aria-hidden="true" />}
                title={view === "claim" ? "No orders waiting to be claimed" : "No orders in progress"}
                description={view === "claim" ? "New orders routed to your laboratory will appear here." : "Claim an order to begin entering results."} />
            : <ul className="divide-y divide-line">
                {visibleOrders.map((o) => {
                  const elapsed = formatTat(o.authored_on, null, o.priority);
                  return (
                    <li key={o.id} className="grid items-center gap-3 p-4 sm:grid-cols-[minmax(0,1fr)_auto]">
                      <div className="min-w-0">
                        <p className="break-words font-semibold text-ink">{o.code_display} <span className="font-mono text-xs font-normal text-ink-3">{o.code_code}</span></p>
                        <p className="mt-1 text-sm text-ink-2">Patient <span className="font-mono">{o.patient_app_id}</span></p>
                        <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                          <span className={`rounded border px-2 py-0.5 ${priorityBadgeClass(o.priority)}`}>{o.priority.toUpperCase()} order</span>
                          {elapsed && <span className={`rounded border px-2 py-0.5 tabular-nums ${tatBadgeClass(elapsed.tone)}`}>Time since order {elapsed.label}</span>}
                          {o.status !== "active" && <StatusBadge status={o.status} />}
                        </div>
                      </div>
                      {o.accepted ? (
                        <Link href={`/lab/${o.id}`} className="w-fit rounded-[var(--radius-sm)] bg-accent px-3 py-2 text-sm font-semibold text-accent-fg">
                          {o.status === "active" ? "Enter results" : "View order"}
                        </Link>
                      ) : (
                        <form action={acceptOrder}>
                          <input type="hidden" name="orderId" value={o.id} />
                          <SubmitButton className="inline-flex items-center gap-2 rounded-[var(--radius-sm)] bg-accent px-3 py-2 text-sm font-semibold text-accent-fg">
                            <CheckCircle2 className="h-4 w-4" aria-hidden="true" /> Claim order
                          </SubmitButton>
                        </form>
                      )}
                    </li>
                  );
                })}
              </ul>}
        </SectionCard>
      )}
    </div>
  );
}
