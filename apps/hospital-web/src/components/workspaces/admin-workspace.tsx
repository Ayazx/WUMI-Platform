import type { SupabaseClient } from "@supabase/supabase-js";
import { Banner } from "@/components/ui/banner";
import { refusal } from "@/lib/errors";
import { formatMoney } from "@/lib/money.mjs";
import {
  ActionGrid,
  KpiGrid,
  WorkspaceHeader,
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
  const [invoicesRes, railsRes] = await Promise.all([
    supabase.rpc("api_list_invoices", {
      p_organization_id: facility.id,
      p_status: null,
    }),
    supabase.rpc("api_get_rails_ledger", {
      p_organization_id: facility.id,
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
      href: "/dashboard",
      title: "Executive Dashboard",
      description: "Inspect 14-day patient flow, revenue rails, diagnostics, and governance telemetry.",
      emphasis: "primary",
    },
    {
      href: "/staff",
      title: "Staff & Role Invites",
      description: "Issue role-bound invite codes, approve staff, and manage overrides.",
    },
    {
      href: "/billing",
      title: "Billing & Receipts",
      description: "Issue invoices, record payments, and print thermal receipts.",
    },
    {
      href: "/rails",
      title: "Rails Ledger",
      description: "Inspect payment volume, accrued take, and immutable ledger entries.",
    },
    {
      href: "/operations",
      title: "Operations & Freeze",
      description: "Control facility write-freeze state and review incident logs.",
    },
    {
      href: "/merge",
      title: "Duplicate Merge",
      description: "Resolve duplicate patient records with full audit history.",
    },
    {
      href: "/onboarding/register-organization",
      title: "Register New Organization",
      description: "Submit a legal entity and new operational branch for verification.",
    },
  ];

  return (
    <div>
      <WorkspaceHeader
        eyebrow="Facility Command Center"
        title={facility.name}
        subtitle="Staff governance, billing collections, rails ledger, and facility operations."
        email={email}
        role={role}
        aal={aal}
        timezone={facility.timezone}
      />

      {invoicesRes.error && (
        <Banner tone="danger">{refusal(invoicesRes.error.message)}</Banner>
      )}

      <KpiGrid items={kpis} />

      <ActionGrid heading="Administration & operations" items={actions} />
    </div>
  );
}
