import type { SupabaseClient } from "@supabase/supabase-js";
import { MotionEnter } from "@/components/motion/motion-enter";
import { Banner } from "@/components/ui/banner";
import { refusal } from "@/lib/errors";
import { formatMoney } from "@/lib/money.mjs";
import {
  ActionGrid,
  KpiGrid,
  WorkspaceAnalyticsPulse,
  WorkspaceHeader,
  extractRoleDailyBarData,
  type ActionCardItem,
  type KpiItem,
} from "./workspace-ui";

type Invoice = {
  status: string;
  total: number;
  amount_paid: number;
};

type Ledger = {
  rate: number;
  totals: { entries: number; base: number; fees: number };
};

export async function AdminWorkspace({
  supabase,
  facility,
  role,
  email,
  aal,
}: {
  supabase: SupabaseClient;
  facility: { id: string; name: string; timezone?: string | null };
  role: "clinic_admin" | "hospital_admin";
  email?: string | null;
  aal?: string | null;
}) {
  const [invoicesRes, railsRes, analyticsRes] = await Promise.all([
    supabase.rpc("api_list_invoices", {
      p_organization_id: facility.id,
      p_status: null,
    }),
    supabase.rpc("api_get_rails_ledger", {
      p_organization_id: facility.id,
    }),
    supabase.rpc("api_get_role_analytics", {
      p_organization_id: facility.id,
      p_role_view: "clinic",
      p_days: 14,
    }),
  ]);

  const bills = (invoicesRes.data ?? []) as Invoice[];
  const unpaidCount = bills.filter(
    (b) => b.status !== "void" && Number(b.total) > Number(b.amount_paid),
  ).length;
  const outstanding = bills
    .filter((b) => b.status !== "void")
    .reduce((sum, b) => sum + (Number(b.total) - Number(b.amount_paid)), 0);

  const ledger = !railsRes.error ? (railsRes.data as Ledger | null) : null;
  const pulseData = !analyticsRes.error
    ? extractRoleDailyBarData(analyticsRes.data, "appointments", "encounters")
    : [];

  const kpis: KpiItem[] = [
    {
      label: "Unpaid invoices",
      value: unpaidCount,
      detail: "Open balances awaiting collection",
      href: "/billing",
      tone: unpaidCount > 0 ? "warn" : "default",
    },
    {
      label: "Outstanding balance",
      value: formatMoney(outstanding, "PKR"),
      detail: "Across non-void facility invoices",
      href: "/billing",
      tone: "accent",
    },
    ...(ledger
      ? [
          {
            label: "Rails volume",
            value: formatMoney(ledger.totals?.base ?? 0, "PKR"),
            detail: `Take ${formatMoney(ledger.totals?.fees ?? 0, "PKR")}`,
            href: "/rails",
          },
          {
            label: "Rails entries",
            value: ledger.totals?.entries ?? 0,
            detail: `${((ledger.rate ?? 0.025) * 100).toFixed(1)}% accrued take rate`,
            href: "/rails",
          },
        ]
      : []),
  ];

  const actions: ActionCardItem[] = [
    {
      href: "/dashboard?view=clinic",
      title: "Open Analytics Dashboard",
      description:
        "Inspect 14-day patient flow, revenue rails, diagnostics SLA, and governance telemetry.",
      emphasis: "primary",
    },
    {
      href: "/staff",
      title: "Staff & Role Invites",
      description:
        "Issue role-bound invite codes, approve staff, and manage overrides.",
    },
    {
      href: "/billing",
      title: "Billing & Receipts",
      description:
        "Issue invoices, record payments, and print thermal receipts.",
    },
    {
      href: "/rails",
      title: "Rails Ledger",
      description:
        "Inspect payment volume, accrued take, and immutable ledger entries.",
    },
    {
      href: "/operations",
      title: "Operations & Break-Glass",
      description:
        "Control facility write-freeze state, review break-glass grants, and log incidents.",
    },
    {
      href: "/merge",
      title: "Duplicate Merge",
      description:
        "Resolve duplicate patient records with full audit history.",
    },
    {
      href: "/onboarding/register-organization",
      title: "Register New Organization",
      description:
        "Submit a legal entity and new operational branch for verification.",
    },
  ];

  return (
    <div>
      <MotionEnter delayMs={0}>
        <WorkspaceHeader
          eyebrow="Facility Command Center"
          title={facility.name}
          subtitle="Staff governance, billing collections, rails ledger, and facility operations."
          email={email}
          role={role}
          aal={aal}
          timezone={facility.timezone}
          analyticsHref="/dashboard?view=clinic"
        />
      </MotionEnter>

      {invoicesRes.error && (
        <Banner tone="danger">{refusal(invoicesRes.error.message)}</Banner>
      )}

      <MotionEnter delayMs={50}>
        <KpiGrid items={kpis} />
      </MotionEnter>

      {pulseData.length > 0 && (
        <MotionEnter delayMs={90}>
          <WorkspaceAnalyticsPulse
            title="14-Day Clinic Activity Pulse"
            description="Scheduled appointments vs. clinical encounters across this facility."
            ariaLabel="14-day clinic appointments and encounters chart"
            dashboardHref="/dashboard?view=clinic"
            data={pulseData}
            series={[
              { key: "appointments", label: "Appointments", tone: "tide" },
              { key: "encounters", label: "Encounters", tone: "accent" },
            ]}
          />
        </MotionEnter>
      )}

      <MotionEnter delayMs={130}>
        <ActionGrid heading="Administration & operations" items={actions} />
      </MotionEnter>
    </div>
  );
}
