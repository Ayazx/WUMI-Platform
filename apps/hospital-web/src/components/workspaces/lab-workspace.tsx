import Link from "next/link";
import type { SupabaseClient } from "@supabase/supabase-js";
import { MotionEnter } from "@/components/motion/motion-enter";
import { Banner } from "@/components/ui/banner";
import { StatusBadge } from "@/components/ui/status-badge";
import { refusal } from "@/lib/errors";
import {
  ActionGrid,
  KpiGrid,
  WorkspaceAnalyticsPulse,
  WorkspaceHeader,
  WorkspaceListSection,
  extractRoleDailyBarData,
  type ActionCardItem,
  type KpiItem,
} from "./workspace-ui";

type LabOrder = {
  id: string;
  status: string;
  accepted: boolean;
  priority: string;
  code_code: string;
  code_display: string;
  authored_on: string;
  patient_app_id: string;
};

export async function LabWorkspace({
  supabase,
  facility,
  role,
  email,
  aal,
}: {
  supabase: SupabaseClient;
  facility: { id: string; name: string; timezone?: string | null };
  role: "lab_technician" | "lab_admin";
  email?: string | null;
  aal?: string | null;
}) {
  const isLabAdmin = role === "lab_admin";
  const [{ data, error }, analyticsRes] = await Promise.all([
    supabase.rpc("api_get_lab_inbox", {}),
    supabase.rpc("api_get_role_analytics", {
      p_organization_id: facility.id,
      p_role_view: "lab",
      p_days: 14,
    }),
  ]);
  const orders = (data ?? []) as LabOrder[];

  const unclaimed = orders.filter((o) => !o.accepted).length;
  const inProgress = orders.filter(
    (o) => o.accepted && o.status === "active",
  ).length;
  const topOrders = orders.slice(0, 6);
  const pulseData = !analyticsRes.error
    ? extractRoleDailyBarData(analyticsRes.data, "released", "ordered")
    : [];

  const kpis: KpiItem[] = [
    {
      label: "Unclaimed orders",
      value: unclaimed,
      detail: "Incoming requisitions waiting to be claimed",
      href: "/lab",
      tone: unclaimed > 0 ? "warn" : "default",
    },
    {
      label: "Claimed in progress",
      value: inProgress,
      detail: "Active orders ready for analyte entry & release",
      href: "/lab",
      tone: "accent",
    },
    {
      label: "Total in inbox",
      value: orders.length,
      detail: "All orders routed to this lab",
      href: "/lab",
    },
  ];

  const actions: ActionCardItem[] = [
    {
      href: "/lab",
      title: "Open Lab Inbox",
      description:
        "Claim incoming orders, enter analyte values, and sign reports.",
      emphasis: "primary",
    },
    {
      href: "/dashboard?view=lab",
      title: "Open Analytics Dashboard",
      description:
        "Track 14-day lab throughput, STAT/Urgent TAT SLA compliance, and top panels.",
    },
    ...(isLabAdmin
      ? [
          {
            href: "/staff",
            title: "Staff & Invites",
            description:
              "Invite lab technicians and manage facility role permissions.",
          },
          {
            href: "/operations",
            title: "Facility Operations",
            description:
              "Review write-freeze controls, break-glass queue, and incident logs.",
          },
        ]
      : []),
  ];

  return (
    <div>
      <MotionEnter delayMs={0}>
        <WorkspaceHeader
          eyebrow={isLabAdmin ? "Lab Operations Workbench" : "Lab Workbench"}
          title={facility.name}
          subtitle={
            isLabAdmin
              ? "Incoming lab orders, result release, and laboratory operations."
              : "Claim routed orders, record analyte results, and sign reports."
          }
          email={email}
          role={role}
          aal={aal}
          timezone={facility.timezone}
          analyticsHref="/dashboard?view=lab"
        />
      </MotionEnter>

      {error && <Banner tone="danger">{refusal(error.message)}</Banner>}

      <MotionEnter delayMs={50}>
        <KpiGrid items={kpis} />
      </MotionEnter>

      {pulseData.length > 0 && (
        <MotionEnter delayMs={90}>
          <WorkspaceAnalyticsPulse
            title="14-Day Laboratory Throughput"
            description="Released diagnostic reports compared against routed orders."
            ariaLabel="14-day laboratory reports released vs orders received chart"
            dashboardHref="/dashboard?view=lab"
            data={pulseData}
            series={[
              { key: "released", label: "Reports released", tone: "tide" },
              { key: "ordered", label: "Orders received", tone: "accent" },
            ]}
          />
        </MotionEnter>
      )}

      <MotionEnter delayMs={130}>
        <ActionGrid heading="Workbench actions" items={actions} />
      </MotionEnter>

      <MotionEnter delayMs={170}>
        <WorkspaceListSection
          title="Recent lab orders"
          count={topOrders.length}
          actionHref="/lab"
          actionLabel="Open Lab Inbox"
          emptyMessage="No orders are routed to this lab right now."
        >
          {topOrders.map((order) => (
            <li
              key={order.id}
              className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm transition-colors hover:bg-hover/40"
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs text-ink-2">
                    {order.patient_app_id}
                  </span>
                  <span className="text-xs font-medium uppercase tracking-wide text-warn">
                    {order.priority}
                  </span>
                  <StatusBadge
                    status={order.accepted ? "claimed" : order.status}
                  />
                </div>
                <p className="mt-0.5 truncate text-xs text-ink-3">
                  {order.code_display}
                  {order.code_code ? ` · ${order.code_code}` : ""}
                </p>
              </div>
              <Link
                href={order.accepted ? `/lab/${order.id}` : "/lab"}
                className="shrink-0 rounded-[var(--radius-sm)] border border-line-strong px-2.5 py-1 text-xs font-medium text-accent-ink transition-colors hover:bg-surface"
              >
                {order.accepted ? "Enter results →" : "Claim in inbox →"}
              </Link>
            </li>
          ))}
        </WorkspaceListSection>
      </MotionEnter>
    </div>
  );
}
