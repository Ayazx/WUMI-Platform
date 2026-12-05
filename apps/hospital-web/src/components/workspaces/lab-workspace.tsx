import styles from "./workspace.module.css";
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
  QueueRow,
  orderPriority,
  extractRoleDailyBarData,
  facilityDayOrdinal,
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
    supabase.rpc("api_get_lab_inbox", { p_limit: 50, p_offset: 0 }),
    supabase.rpc("api_get_role_analytics", {
      p_organization_id: facility.id,
      p_role_view: "lab",
      p_days: 90,
    }),
  ]);
  const orders = (data ?? []) as LabOrder[];

  const unclaimed = orders.filter((o) => !o.accepted).length;
  const inProgress = orders.filter(
    (o) => o.accepted && o.status === "active",
  ).length;
  const topOrders = [...orders].sort((a, b) =>
    orderPriority(a.priority) - orderPriority(b.priority) ||
    (a.authored_on || "").localeCompare(b.authored_on || ""),
  ).slice(0, 6);
  const pulseData = !analyticsRes.error
    ? extractRoleDailyBarData(analyticsRes.data, "released", "ordered")
    : [];

  const kpis: KpiItem[] = [
    {
      label: "Unclaimed orders",
      value: error ? "Unavailable" : unclaimed,
      detail: "Awaiting a laboratory claim",
      href: "/lab?view=claim",
      tone: unclaimed > 0 ? "warn" : "default",
    },
    {
      label: "Claimed in progress",
      value: error ? "Unavailable" : inProgress,
      detail: "Active orders claimed by the laboratory",
      href: "/lab?view=progress",
      tone: "accent",
    },
    {
      label: orders.length === 50 ? "Inbox snapshot" : "Total in inbox",
      value: error ? "Unavailable" : orders.length,
      detail: orders.length === 50 ? "Counts cover the first 50 routed orders" : "All orders routed to this lab",
    },
  ];

  const actions: ActionCardItem[] = [
    { href: "/lab?view=claim", title: "Incoming orders", description: "Claim a routed order for your laboratory." },
    { href: "/lab?view=progress", title: "Work in progress", description: "Open a claimed order to continue result entry." },
    { href: "/lab?view=history", title: "Report history", description: "Find a report that has been released." },
    ...(isLabAdmin ? [
      {
        href: "/staff",
        title: "Staff and invitations",
        description: "Manage lab staff and invitations.",
      },
      {
        href: "/operations",
        title: "Facility operations",
        description: "Review facility access and incidents.",
      },
    ] : []),
  ];

  return (
    <div className={styles.layout}>
      <MotionEnter delayMs={0}>
        <WorkspaceHeader
          eyebrow="Laboratory"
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
          primaryAction={{ label: "Open lab orders", href: "/lab" }}
          analyticsHref="/dashboard?view=lab"
        />
      </MotionEnter>

      <KpiGrid items={kpis} />

      {error && (
        <Banner tone="danger">
          {refusal(error.message)} <Link href="/lab" className="font-medium underline">Open lab orders</Link>
        </Banner>
      )}

      {!error && (
        <MotionEnter className={styles.work}>
          <WorkspaceListSection
            title="Lab orders"
            count={orders.length}
            emptyMessage="No orders are routed to this lab right now."
          >
            {topOrders.map((order) => (
              <QueueRow
                key={order.id}
                title={order.code_display || order.code_code || "Lab order"}
                detail={[order.patient_app_id, order.code_code, order.accepted ? "Claimed by the laboratory" : "Awaiting a laboratory claim"].filter(Boolean).join(" · ")}
                priority={order.priority}
                state={<StatusBadge status={order.status} />}
                href={order.accepted ? `/lab/${order.id}` : "/lab?view=claim"}
                action={!order.accepted ? "Open to claim" : order.status === "active" ? "Enter results" : "View order"}
              />
            ))}
          </WorkspaceListSection>
        </MotionEnter>
      )}

      <MotionEnter className={styles.tools}>
        <ActionGrid heading="Workbench actions" items={actions} />
      </MotionEnter>

      {pulseData.length > 0 && (
        <MotionEnter delayMs={120}>
          <WorkspaceAnalyticsPulse
            title="Lab activity"
            endDay={facilityDayOrdinal(facility.timezone)}
            description="Released diagnostic reports compared against routed orders."
            ariaLabel="laboratory reports released vs orders received chart"
            dashboardHref="/dashboard?view=lab"
            data={pulseData}
            series={[
              { key: "released", label: "Reports released", tone: "tide" },
              { key: "ordered", label: "Orders received", tone: "accent" },
            ]}
          />
        </MotionEnter>
      )}

      {analyticsRes.error && <p role="status" className="mt-6 text-sm text-ink-3">Activity trends are unavailable.</p>}
    </div>
  );
}
