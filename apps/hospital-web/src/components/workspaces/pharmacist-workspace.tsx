import styles from "./workspace.module.css";
import Link from "next/link";
import type { SupabaseClient } from "@supabase/supabase-js";
import { MotionEnter } from "@/components/motion/motion-enter";
import { Banner } from "@/components/ui/banner";
import { StatusBadge } from "@/components/ui/status-badge";
import { refusal } from "@/lib/errors";
import {
  KpiGrid,
  WorkspaceAnalyticsPulse,
  WorkspaceHeader,
  WorkspaceListSection,
  QueueRow,
  ActionGrid,
  orderPriority,
  extractRoleDailyBarData,
  facilityDayOrdinal,
  type KpiItem,
} from "./workspace-ui";

type PrescriptionRow = {
  id: string;
  status: string;
  accepted: boolean;
  priority: string;
  authored_on: string;
  patient_app_id: string;
  pharmacy_display_category: string | null;
};

export async function PharmacistWorkspace({
  supabase,
  facility,
  email,
  aal,
}: {
  supabase: SupabaseClient;
  facility: { id: string; name: string; timezone?: string | null };
  email?: string | null;
  aal?: string | null;
}) {
  const [{ data, error }, analyticsRes] = await Promise.all([
    supabase.rpc("api_get_pharmacy_inbox", { p_limit: 50, p_offset: 0 }),
    supabase.rpc("api_get_role_analytics", {
      p_organization_id: facility.id,
      p_role_view: "pharmacy",
      p_days: 90,
    }),
  ]);
  const rows = (data ?? []) as PrescriptionRow[];

  const unclaimed = rows.filter((r) => !r.accepted).length;
  const claimedForReview = rows.filter(
    (r) => r.accepted && r.status === "active",
  ).length;
  const topScripts = [...rows].sort((a, b) =>
    orderPriority(a.priority) - orderPriority(b.priority) ||
    (a.authored_on || "").localeCompare(b.authored_on || ""),
  ).slice(0, 6);
  const pulseData = !analyticsRes.error
    ? extractRoleDailyBarData(analyticsRes.data, "dispensed", "routed")
    : [];

  const kpis: KpiItem[] = [
    {
      label: "Unclaimed prescriptions",
      value: error ? "Unavailable" : unclaimed,
      detail: "Drug names masked until claimed",
      tone: unclaimed > 0 ? "warn" : "default",
    },
    {
      label: "Claimed prescriptions",
      value: error ? "Unavailable" : claimedForReview,
      detail: "Active prescriptions to review",
      tone: "accent",
    },
    {
      label: rows.length === 50 ? "Inbox snapshot" : "Total in inbox",
      value: error ? "Unavailable" : rows.length,
      detail: rows.length === 50 ? "Counts cover the first 50 routed prescriptions" : "Prescriptions routed to this dispensary",
    },
  ];


  return (
    <div className={styles.layout}>
      <MotionEnter delayMs={0}>
        <WorkspaceHeader
          eyebrow="Pharmacy"
          title={facility.name}
          subtitle="Review prescriptions and the next steps for each order."
          email={email}
          role="pharmacist"
          aal={aal}
          timezone={facility.timezone}
          primaryAction={{ label: "Review prescriptions", href: "/pharmacy" }}
          analyticsHref="/dashboard?view=pharmacy"
        />
      </MotionEnter>

      <KpiGrid items={kpis} />

      {error && (
        <Banner tone="danger">
          {refusal(error.message)} <Link href="/pharmacy" className="font-medium underline">Open pharmacy inbox</Link>
        </Banner>
      )}

      {!error && (
        <MotionEnter className={styles.work}>
          <WorkspaceListSection
            title="Prescription queue"
            count={rows.length}
            emptyMessage="No prescriptions are routed to this pharmacy right now."
          >
            {topScripts.map((script) => (
              <QueueRow
                key={script.id}
                title={script.accepted ? "Claimed prescription" : "Prescription to claim"}
                detail={[script.patient_app_id, script.pharmacy_display_category, !script.accepted && "Medicine name hidden until claimed"].filter(Boolean).join(" · ")}
                priority={script.priority}
                state={<StatusBadge status={script.status} />}
                href="/pharmacy"
                action={script.accepted ? "Open for review" : "Open to claim"}
              />
            ))}
          </WorkspaceListSection>
        </MotionEnter>
      )}

      <MotionEnter className={styles.tools}>
        <ActionGrid heading="Pharmacy actions" items={[
          { href: "/pharmacy?view=refills", title: "Refill requests", description: "Review requests routed to this facility." },
        ]} />
      </MotionEnter>

      {pulseData.length > 0 && (
        <MotionEnter delayMs={80}>
          <WorkspaceAnalyticsPulse
            title="Prescriptions received and dispensed"
            endDay={facilityDayOrdinal(facility.timezone)}
            description="Completed dispenses compared against prescriptions routed to this dispensary."
            ariaLabel="pharmacy dispenses vs routed prescriptions chart"
            dashboardHref="/dashboard?view=pharmacy"
            data={pulseData}
            series={[
              { key: "dispensed", label: "Dispensed", tone: "success" },
              { key: "routed", label: "Prescriptions routed", tone: "tide" },
            ]}
          />
        </MotionEnter>
      )}

      {analyticsRes.error && <p role="status" className="mt-6 text-sm text-ink-3">Activity trends are unavailable.</p>}
    </div>
  );
}
