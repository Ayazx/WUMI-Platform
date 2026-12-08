import styles from "./workspace.module.css";
import type { SupabaseClient } from "@supabase/supabase-js";
import { MotionEnter } from "@/components/motion/motion-enter";
import { Banner } from "@/components/ui/banner";
import { StatusBadge } from "@/components/ui/status-badge";
import { refusal } from "@/lib/errors";
import { formatMoney } from "@/lib/money.mjs";
import {
  ActionGrid,
  QueueRow,
  WorkspaceListSection,
  KpiGrid,
  WorkspaceAnalyticsPulse,
  WorkspaceHeader,
  extractRoleDailyBarData,
  facilityDayOrdinal,
  type ActionCardItem,
  type KpiItem,
} from "./workspace-ui";

type Invoice = {
  id: string;
  number: string;
  currency?: string;
  created_at: string;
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
      p_limit: 50,
    }),
    supabase.rpc("api_get_rails_ledger", {
      p_organization_id: facility.id,
    }),
    supabase.rpc("api_get_role_analytics", {
      p_organization_id: facility.id,
      p_role_view: "clinic",
      p_days: 90,
    }),
  ]);

  const bills = (invoicesRes.data ?? []) as Invoice[];
  const balances = bills
    .filter((invoice) => invoice.status !== "void" && Number(invoice.total) > Number(invoice.amount_paid))
    .sort((a, b) => (a.created_at || "").localeCompare(b.created_at || ""));
  const totalsByCurrency = new Map<string, number>();
  for (const invoice of balances) {
    const currency = invoice.currency || "PKR";
    const amount = Number(invoice.total) - Number(invoice.amount_paid);
    totalsByCurrency.set(currency, (totalsByCurrency.get(currency) || 0) + amount);
  }
  const outstanding = Array.from(totalsByCurrency, ([currency, amount]) => formatMoney(amount, currency));

  const ledger = !railsRes.error ? (railsRes.data as Ledger | null) : null;
  const pulseData = !analyticsRes.error
    ? extractRoleDailyBarData(analyticsRes.data, "appointments", "encounters")
    : [];

  const pendingReviews = analyticsRes.error ? null : analyticsRes.data?.governance?.break_glass_unreviewed;
  const kpis: KpiItem[] = [
    { label: "Access reviews", value: typeof pendingReviews === "number" ? pendingReviews : "Unavailable",
      detail: "Emergency access awaiting review", href: "/operations#break-glass-queue",
      tone: pendingReviews > 0 ? "warn" : "default" },
    {
      label: "Unpaid invoices",
      value: invoicesRes.error ? "Unavailable" : balances.length,
      detail: bills.length === 50 ? "Among the latest 50 invoices" : "Open balances awaiting collection",
      href: "/billing",
      tone: balances.length > 0 ? "warn" : "default",
    },
    {
      label: "Outstanding balance",
      value: invoicesRes.error ? "Unavailable" : outstanding.length > 1 ? `${outstanding.length} currencies` : outstanding[0] ?? formatMoney(0, "PKR"),
      detail: outstanding.length > 1 ? outstanding.join(" · ") : bills.length === 50 ? "Across the latest 50 invoices" : "Across non-void facility invoices",
      href: "/billing",
      tone: "accent",
    },
    {
      label: "Gross collections",
      value: ledger?.totals ? formatMoney(ledger.totals.base, "PKR") : "Unavailable",
      detail: ledger?.totals ? `Wumi fee · ${formatMoney(ledger.totals.fees, "PKR")}` : undefined,
      href: "/rails?view=batches",
    },
  ];

  const actions: ActionCardItem[] = [
    {
      href: "/staff",
      title: "Staff and invitations",
      description: "Review staff access and issue invitations.",
    },
    {
      href: "/billing",
      title: "Invoices and receipts",
      description: "Review balances, record payments, and print receipts.",
    },
    {
      href: "/rails?view=batches",
      title: "Payments and settlements",
      description: "Review collections, fees, and net clinic payouts.",
    },
    {
      href: "/merge",
      title: "Duplicate records",
      description: "Compare possible matches before merging records.",
    },
    {
      href: "/onboarding/register-organization",
      title: "Register an organization",
      description: "Submit a clinic or branch for verification.",
    },
  ];

  return (
    <div className={styles.layout}>
      <MotionEnter delayMs={0}>
        <WorkspaceHeader
          eyebrow="Facility administration"
          title={facility.name}
          subtitle="Review access, staff, and outstanding invoices."
          email={email}
          role={role}
          aal={aal}
          timezone={facility.timezone}
          primaryAction={{ label: "Review emergency access", href: "/operations#break-glass-queue" }}
          analyticsHref="/dashboard?view=clinic"
        />
      </MotionEnter>

      <KpiGrid items={kpis} />

      {invoicesRes.error && (
        <Banner tone="danger">{refusal(invoicesRes.error.message)}</Banner>
      )}

      {!invoicesRes.error && <MotionEnter className={styles.work}>
        <WorkspaceListSection title="Invoices with a balance" count={balances.length} actionHref="/billing" actionLabel="Billing" emptyMessage="No unpaid balances are recorded.">
          {balances.slice(0, 5).map((invoice) => <QueueRow key={invoice.id}
            title={invoice.number || "Invoice"}
            detail={`${formatMoney(Number(invoice.total) - Number(invoice.amount_paid), invoice.currency || "PKR")} remaining`}
            state={<StatusBadge status={invoice.status} />}
            href={`/billing/${invoice.id}`} action="Open invoice" />)}
        </WorkspaceListSection>
      </MotionEnter>}

      <MotionEnter className={styles.tools}>
        <ActionGrid heading="Administration & operations" items={actions} />
      </MotionEnter>

      {pulseData.length > 0 && (
        <MotionEnter delayMs={80}>
          <WorkspaceAnalyticsPulse
            title="Appointments and visits"
            endDay={facilityDayOrdinal(facility.timezone)}
            description="Scheduled appointments vs. clinical encounters across this facility."
            ariaLabel="clinic appointments and encounters chart"
            dashboardHref="/dashboard?view=clinic"
            data={pulseData}
            series={[
              { key: "appointments", label: "Appointments", tone: "tide" },
              { key: "encounters", label: "Encounters", tone: "accent" },
            ]}
          />
        </MotionEnter>
      )}

      {analyticsRes.error && <p role="status" className="mt-6 text-sm text-ink-3">Activity trends are unavailable.</p>}
    </div>
  );
}
