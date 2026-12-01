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
    supabase.rpc("api_get_pharmacy_inbox", {}),
    supabase.rpc("api_get_role_analytics", {
      p_organization_id: facility.id,
      p_role_view: "pharmacy",
      p_days: 14,
    }),
  ]);
  const rows = (data ?? []) as PrescriptionRow[];

  const unclaimed = rows.filter((r) => !r.accepted).length;
  const readyToDispense = rows.filter(
    (r) => r.accepted && r.status === "active",
  ).length;
  const topScripts = rows.slice(0, 6);
  const pulseData = !analyticsRes.error
    ? extractRoleDailyBarData(analyticsRes.data, "dispensed", "routed")
    : [];

  const kpis: KpiItem[] = [
    {
      label: "Unclaimed prescriptions",
      value: unclaimed,
      detail: "Drug names masked until claimed",
      href: "/pharmacy",
      tone: unclaimed > 0 ? "warn" : "default",
    },
    {
      label: "Claimed ready to dispense",
      value: readyToDispense,
      detail: "Active scripts awaiting safety check & dispense",
      href: "/pharmacy",
      tone: "accent",
    },
    {
      label: "Total in inbox",
      value: rows.length,
      detail: "Prescriptions routed to this dispensary",
      href: "/pharmacy",
    },
  ];

  const actions: ActionCardItem[] = [
    {
      href: "/pharmacy",
      title: "Open Pharmacy Inbox",
      description:
        "Claim masked prescriptions, review fail-closed safety checks, and dispense.",
      emphasis: "primary",
    },
    {
      href: "/dashboard?view=pharmacy",
      title: "Open Analytics Dashboard",
      description:
        "Inspect 14-day dispense throughput, clinical safety holds, overrides, and turnaround.",
    },
  ];

  return (
    <div>
      <MotionEnter delayMs={0}>
        <WorkspaceHeader
          eyebrow="Dispensary Workbench"
          title={facility.name}
          subtitle="Pre-claim drug masking, clinical safety checks, and step-up dispensing."
          email={email}
          role="pharmacist"
          aal={aal}
          timezone={facility.timezone}
          analyticsHref="/dashboard?view=pharmacy"
        />
      </MotionEnter>

      {error && <Banner tone="danger">{refusal(error.message)}</Banner>}

      <MotionEnter delayMs={50}>
        <KpiGrid items={kpis} />
      </MotionEnter>

      {pulseData.length > 0 && (
        <MotionEnter delayMs={90}>
          <WorkspaceAnalyticsPulse
            title="14-Day Dispensary Throughput"
            description="Completed dispenses compared against prescriptions routed to this dispensary."
            ariaLabel="14-day pharmacy dispenses vs routed prescriptions chart"
            dashboardHref="/dashboard?view=pharmacy"
            data={pulseData}
            series={[
              { key: "dispensed", label: "Dispensed", tone: "success" },
              { key: "routed", label: "Prescriptions routed", tone: "tide" },
            ]}
          />
        </MotionEnter>
      )}

      <MotionEnter delayMs={130}>
        <ActionGrid heading="Dispensary actions" items={actions} />
      </MotionEnter>

      <MotionEnter delayMs={170}>
        <WorkspaceListSection
          title="Prescription queue"
          count={topScripts.length}
          actionHref="/pharmacy"
          actionLabel="Open Pharmacy Inbox"
          emptyMessage="No prescriptions are routed to this pharmacy right now."
        >
          {topScripts.map((script) => (
            <li
              key={script.id}
              className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm transition-colors hover:bg-hover/40"
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs text-ink-2">
                    {script.patient_app_id}
                  </span>
                  <span className="text-xs font-medium uppercase tracking-wide text-warn">
                    {script.priority}
                  </span>
                  <StatusBadge
                    status={script.accepted ? "claimed" : script.status}
                  />
                </div>
                <p className="mt-0.5 truncate text-xs text-ink-3">
                  {script.pharmacy_display_category ?? "General category"}
                  {!script.accepted && (
                    <span className="text-ink-3">
                      {" "}
                      · Drug masked until claimed
                    </span>
                  )}
                </p>
              </div>
              <Link
                href="/pharmacy"
                className="shrink-0 rounded-[var(--radius-sm)] border border-line-strong px-2.5 py-1 text-xs font-medium text-accent-ink transition-colors hover:bg-surface"
              >
                {script.accepted ? "Review & dispense →" : "Claim script →"}
              </Link>
            </li>
          ))}
        </WorkspaceListSection>
      </MotionEnter>
    </div>
  );
}
