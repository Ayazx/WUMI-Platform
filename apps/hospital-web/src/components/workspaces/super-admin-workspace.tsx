import styles from "./workspace.module.css";
import { shortDateLabel, type PlatformAnalytics } from "@/lib/platform-analytics";
import { MotionEnter } from "@/components/motion/motion-enter";
import type { FacilityRow } from "@/lib/dashboard-nav";
import {
  ActionGrid,
  KpiGrid,
  WorkspaceHeader,
  WorkspaceAnalyticsPulse,
  facilityDayOrdinal,
  WorkspaceListSection,
  formatRoleLabel,
  type ActionCardItem,
  type KpiItem,
} from "./workspace-ui";

export function SuperAdminWorkspace({
  facility,
  facilities,
  facilitiesUnavailable = false,
  analytics = null,
  email,
  aal,
}: {
  facility: { id: string; name: string; timezone?: string | null } | null;
  facilities: readonly FacilityRow[];
  facilitiesUnavailable?: boolean;
  analytics?: PlatformAnalytics | null;
  email?: string | null;
  aal?: string | null;
}) {
  const kpis: KpiItem[] = [
    {
      label: "Your facilities",
      value: facilitiesUnavailable ? "Unavailable" : facilities.length,
      detail: "Operational facilities accessible to your governance account",
      href: "/platform",
      tone: "accent",
    },
    { label: "Pending applications", value: analytics?.organizations.pending ?? "Unavailable",
      detail: "Organizations awaiting verification", href: "/platform", tone: "accent" },
    { label: "Access reviews", value: analytics?.unreviewedBreakGlass ?? "Unavailable",
      detail: "Unreviewed emergency access across the network", href: "/operations#break-glass-queue" },
  ];

  const actions: ActionCardItem[] = [
    {
      href: "/staff",
      title: "Staff and invitations",
      description: "Review staff accounts and memberships.",
    },
    {
      href: "/operations",
      title: "Access reviews and operations",
      description: "Review emergency access, incidents, and facility controls.",
    },
    {
      href: "/onboarding/register-organization",
      title: "Register an organization",
      description: "Submit an organization for verification.",
    },
  ];

  const previewFacilities = facilities.slice(0, 8);

  return (
    <div className={styles.layout}>
      <MotionEnter delayMs={0}>
        <WorkspaceHeader
          eyebrow="Platform administration"
          title={facility?.name ?? "Wumi Health"}
          subtitle="Review applications, staff, and facility access."
          email={email}
          role="super_admin"
          aal={aal}
          timezone={facility?.timezone}
          primaryAction={{ label: "Review organization applications", href: "/platform" }}
          analyticsHref="/dashboard?view=platform"
        />
      </MotionEnter>

      <KpiGrid items={kpis} />



      <MotionEnter className={styles.work}>
        {facilitiesUnavailable ? <p role="status" className="my-5 text-sm text-ink-2">Your facility list is unavailable.</p> : <WorkspaceListSection
          title="Your facilities"
          count={facilities.length}
          actionHref="/platform"
          actionLabel="Review applications"
          emptyMessage="No active facilities are currently linked to this account."
        >
          {previewFacilities.map((row) => (
            <li
              key={row.organization_id}
              className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm transition-colors hover:bg-hover/40"
            >
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium text-ink">{row.name}</p>
              </div>
              <span className="shrink-0 rounded-[var(--radius-sm)] border border-line-strong bg-surface px-2 py-0.5 text-xs text-ink-2">
                {formatRoleLabel(row.role)}
              </span>
            </li>
          ))}
        </WorkspaceListSection>}
      </MotionEnter>

      <MotionEnter className={styles.tools}>
        <ActionGrid heading="Governance actions" items={actions} />
      </MotionEnter>

      {analytics ? <WorkspaceAnalyticsPulse
        title="Activity across facilities"
        description="Visits, lab reports, and dispensed prescriptions across the network."
        ariaLabel="Network activity"
        dashboardHref="/dashboard?view=platform"
        endDay={facilityDayOrdinal(analytics.timezone)}
        data={analytics.networkDailyActivity.map((day) => ({
          label: shortDateLabel(day.date),
          sublabel: day.date,
          values: { encounters: day.encounters, labs: day.labs, dispenses: day.dispenses },
        }))}
        series={[
          { key: "encounters", label: "Visits", tone: "accent" },
          { key: "labs", label: "Lab reports", tone: "tide" },
          { key: "dispenses", label: "Dispenses", tone: "success" },
        ]}
      /> : <p role="status" className="mt-6 text-sm text-ink-3">Network activity figures are unavailable.</p>}
    </div>
  );
}
