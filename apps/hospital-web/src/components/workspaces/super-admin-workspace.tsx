import type { FacilityRow } from "@/lib/dashboard-nav";
import {
  ActionGrid,
  KpiGrid,
  WorkspaceHeader,
  WorkspaceListSection,
  formatRoleLabel,
  type ActionCardItem,
  type KpiItem,
} from "./workspace-ui";

export function SuperAdminWorkspace({
  facility,
  facilities,
  email,
  aal,
}: {
  facility: { id: string; name: string; timezone?: string | null } | null;
  facilities: readonly FacilityRow[];
  email?: string | null;
  aal?: string | null;
}) {
  const kpis: KpiItem[] = [
    {
      label: "Active facilities",
      value: facilities.length,
      detail: "Operational facilities accessible to your governance account",
      href: "/platform",
      tone: "accent",
    },
    {
      label: "Active scope",
      value: facility ? facility.name : "Global",
      detail: facility ? "Selected facility context" : "Platform-wide governance mode",
      href: "/operations",
    },
  ];

  const actions: ActionCardItem[] = [
    {
      href: "/platform",
      title: "Organization Verification Queue",
      description: "Review legal entity filings, verify licenses, and activate branches.",
      emphasis: "primary",
    },
    {
      href: "/staff",
      title: "Staff & Global Users",
      description: "Audit staff memberships, approve accounts, and manage overrides.",
    },
    {
      href: "/operations",
      title: "Facility Operations",
      description: "Inspect freeze states, break-glass activity, and incident logs.",
    },
    {
      href: "/onboarding/register-organization",
      title: "Register Organization",
      description: "Create a new legal organization and primary operational facility.",
    },
  ];

  const previewFacilities = facilities.slice(0, 8);

  return (
    <div>
      <WorkspaceHeader
        eyebrow="Platform Governance Console"
        title={facility?.name ?? "Wumi Platform Governance"}
        subtitle="Organization verification, global staff oversight, and operational readiness."
        email={email}
        role="super_admin"
        aal={aal}
        timezone={facility?.timezone}
      />

      <KpiGrid items={kpis} />

      <ActionGrid heading="Governance actions" items={actions} />

      <WorkspaceListSection
        title="Active facilities managed"
        count={facilities.length}
        actionHref="/platform"
        actionLabel="Open Verification Queue"
        emptyMessage="No active facilities are currently linked to this account."
      >
        {previewFacilities.map((row) => (
          <li
            key={row.organization_id}
            className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm"
          >
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium text-ink">{row.name}</p>
              <p className="truncate font-mono text-xs text-ink-4">
                {row.organization_id}
              </p>
            </div>
            <span className="shrink-0 rounded-[var(--radius-sm)] border border-line-strong bg-surface px-2 py-0.5 text-xs text-ink-2">
              {formatRoleLabel(row.role)}
            </span>
          </li>
        ))}
      </WorkspaceListSection>
    </div>
  );
}
