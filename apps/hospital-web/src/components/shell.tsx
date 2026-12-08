import Image from "next/image";
import { FacilityThemeSync } from "@/components/brand/facility-theme-sync";
import { readFacilityBranding } from "@/lib/facility-branding";
import { CommandPalette } from "@/components/command-palette";
import { LiveClock } from "@/components/live-clock";
import { Nav } from "@/components/nav";
import {
  NotificationBell,
  type NotificationItem,
} from "@/components/notification-bell";
import { Banner } from "@/components/ui/banner";
import { SubmitButton } from "@/components/ui/submit-button";
import { formatRoleLabel } from "@/components/workspaces/workspace-ui";
import { workstationDestinations } from "@/lib/dashboard-nav";
import { reportAlertStatus } from "@/lib/report-alerts";
import { refusal } from "@/lib/errors";
import {
  activeOrganization,
  readCachedDashboardCapabilities,
  readFacilitiesResult,
} from "@/lib/facility-context";
import { switchFacility } from "@/lib/facility-actions";
import { createServerSupabase } from "@/lib/supabase/server";


function parseNotifications(raw: unknown): NotificationItem[] {
  if (!Array.isArray(raw)) return [];
  const items: NotificationItem[] = [];
  for (const row of raw) {
    if (!row || typeof row !== "object") continue;
    const rec = row as Record<string, unknown>;
    const id = typeof rec.id === "string" ? rec.id : null;
    const title = typeof rec.title === "string" ? rec.title : null;
    if (!id || !title) continue;
    items.push({
      id,
      title,
      body: typeof rec.body === "string" ? rec.body : null,
      kind: typeof rec.kind === "string" ? rec.kind : null,
      resource_type:
        typeof rec.resource_type === "string" ? rec.resource_type : null,
      resource_id:
        typeof rec.resource_id === "string" ? rec.resource_id : null,
      created_at: typeof rec.created_at === "string" ? rec.created_at : null,
      read_at: typeof rec.read_at === "string" ? rec.read_at : null,
    });
  }
  return items;
}

async function readNotificationsSafe(): Promise<{ notifications: NotificationItem[] | null; incomplete?: boolean }> {
  try {
    const supabase = await createServerSupabase();
    const { data, error } = await supabase.rpc("api_list_my_notifications", {
      p_limit: 20,
      p_offset: 0,
    });
    if (error || !Array.isArray(data)) return { notifications: null };
    const items = parseNotifications(data);
    if (!items.length && data.length) return { notifications: null };
    const notifications = await Promise.all(items.map(async (item) => {
      if (!item.resource_id || !["result_critical", "result_critical_escalation"].includes(item.kind ?? "")) return item;
      return { ...item, alertStatus: await reportAlertStatus(item.resource_id) };
    }));
    return { notifications, incomplete: data.length !== items.length };
  } catch {
    return { notifications: null };
  }
}

/**
 * ADR-0016 Phase 2 — one shell for every protected route. Pages own data and
 * their loading/empty/error states; the shell owns brand, tenant context, nav
 * and sign-out.
 */
export async function Shell({ children, hasPatientAccount = false }: { children: React.ReactNode; hasPatientAccount?: boolean }) {
  const { facilities, error: facilitiesError } = await readFacilitiesResult();
  const organizationId = await activeOrganization(facilities);
  const current = facilities.find((row) => row.organization_id === organizationId);
  // One option per facility: a person can hold several roles at one facility (e.g. owner and pharmacist).
  const facilityOptions = [...new Map(facilities.map((row) => [row.organization_id, {
    ...row,
    roles: facilities.filter((f) => f.organization_id === row.organization_id).map((f) => formatRoleLabel(f.role)).join(" + "),
  }])).values()];

  const [capabilities, notificationFeed, result] = await Promise.all([
    organizationId ? readCachedDashboardCapabilities(organizationId) : null,
    readNotificationsSafe(),
    organizationId ? createServerSupabase().then(client => readFacilityBranding(client, organizationId)) : null,
  ]);

  const branding = result?.branding;
  const commandRoutes = workstationDestinations(capabilities, facilities);

  return (
    <div data-facility-default-theme={branding?.theme ?? undefined} className="wumi-shell min-h-screen w-full min-w-0 bg-surface text-ink lg:grid lg:grid-cols-[248px_minmax(0,1fr)]">
      <FacilityThemeSync theme={branding?.theme} />
      <a href="#staff-main" className="wumi-skip-link print:hidden">Skip to clinical content</a>
      <Nav links={commandRoutes} hasPatientAccount={hasPatientAccount} />
      <main id="staff-main" tabIndex={-1} className="min-w-0 min-h-screen bg-surface text-ink">
        <header className="wumi-shell-header sticky top-0 z-10 border-b border-line px-4 py-3 sm:px-8 print:hidden">
          <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 flex-1 basis-64 flex-wrap items-center gap-3">
              {branding?.has_logo && <Image src={`/api/facility-logo?facility=${organizationId}&v=${branding.revision}`} unoptimized alt="" width={40} height={40} className="size-10 rounded-[var(--radius-sm)] bg-raised object-contain" />}
              {facilityOptions.length > 1 ? (
                <form
                  action={switchFacility}
                  className="flex min-w-0 max-w-full flex-wrap items-center gap-2.5"
                >
                  <label
                    className="font-mono text-[11px] font-medium uppercase tracking-[0.12em] text-ink-3"
                    htmlFor="active-facility"
                  >
                    Facility
                  </label>
                  <select
                    id="active-facility"
                    name="organizationId"
                    defaultValue={organizationId ?? ""}
                    className="w-full max-w-full min-w-0 rounded-[var(--radius-sm)] border border-line-strong bg-sunken px-3 py-1.5 text-xs sm:w-auto sm:text-sm text-ink shadow-[var(--lift-sm)] transition-colors duration-150 hover:border-line-strong"
                  >
                    <option value="">Select facility…</option>
                    {facilityOptions.map((row) => (
                      <option key={row.organization_id} value={row.organization_id}>
                        {row.name} · {row.roles}
                      </option>
                    ))}
                  </select>
                  <SubmitButton className="rounded-[var(--radius-sm)] bg-accent px-3.5 py-1.5 text-sm font-semibold text-accent-fg shadow-[var(--lift-sm)] hover:bg-accent-hover">
                    Switch facility
                  </SubmitButton>
                </form>
              ) : current ? (
                <div className="flex flex-wrap items-center gap-2 text-xs text-ink-3">
                  <span
                    aria-hidden="true"
                    className="inline-block h-1.5 w-1.5 rounded-full bg-tide"
                  />
                  <span className="font-medium text-ink-2">Working at {current.name}</span>
                  <span aria-hidden="true" className="text-ink-4">
                    ·
                  </span>
                  <span className="rounded-[var(--radius-sm)] border border-line-strong bg-raised px-2 py-0.5 text-[11px] font-medium text-ink-2 shadow-[var(--lift-sm)]">
                    {facilityOptions.find((f) => f.organization_id === current.organization_id)?.roles ?? formatRoleLabel(current.role)}
                  </span>
                </div>
              ) : null}
            </div>

            <div className="flex max-w-full flex-wrap items-center gap-2">
              <div className="hidden xl:block"><LiveClock /></div>
              <CommandPalette routes={commandRoutes} />
              <NotificationBell {...notificationFeed} />
            </div>
          </div>
        </header>
        <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-8 sm:py-8">
          {facilitiesError && <Banner tone="danger">{refusal(facilitiesError)}</Banner>}
          {children}
        </div>
      </main>
    </div>
  );
}
