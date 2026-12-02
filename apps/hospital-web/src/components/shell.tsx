import { CommandPalette, type CommandRoute } from "@/components/command-palette";
import { LiveClock } from "@/components/live-clock";
import { Nav } from "@/components/nav";
import {
  NotificationBell,
  type NotificationItem,
} from "@/components/notification-bell";
import { ShortcutsHelp } from "@/components/shortcuts-help";
import { Banner } from "@/components/ui/banner";
import { SubmitButton } from "@/components/ui/submit-button";
import { formatRoleLabel } from "@/components/workspaces/workspace-ui";
import { visibleLinks } from "@/lib/dashboard-nav";
import { refusal } from "@/lib/errors";
import {
  activeOrganization,
  readCachedDashboardCapabilities,
  readFacilitiesResult,
} from "@/lib/facility-context";
import { switchFacility } from "@/lib/facility-actions";
import { createServerSupabase } from "@/lib/supabase/server";

const EXTRA_COMMAND_ROUTES: readonly CommandRoute[] = [
  {
    href: "/dashboard",
    label: "Executive Dashboard",
    section: "Analytics",
    keywords: "metrics charts telemetry kpi revenue rails",
  },
  {
    href: "/staff",
    label: "Staff & Invites",
    section: "Admin",
    keywords: "roles members invitations permissions",
  },
  {
    href: "/platform",
    label: "Platform Console",
    section: "Platform",
    keywords: "super admin organizations global",
  },
  {
    href: "/onboarding/register-organization",
    label: "Register Organization",
    section: "Onboarding",
    keywords: "new clinic hospital branch",
  },
  {
    href: "/verify",
    label: "Verify Certificate",
    section: "Verification",
    keywords: "medical certificate wmc qr authenticity zero phi",
  },
];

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

async function readNotificationsSafe(): Promise<NotificationItem[]> {
  try {
    const supabase = await createServerSupabase();
    const { data, error } = await supabase.rpc("api_list_my_notifications", {
      p_limit: 20,
      p_offset: 0,
    });
    if (error) return [];
    return parseNotifications(data);
  } catch {
    return [];
  }
}

/**
 * ADR-0016 Phase 2 — one shell for every protected route. Pages own data and
 * their loading/empty/error states; the shell owns brand, tenant context, nav
 * and sign-out.
 */
export async function Shell({ children }: { children: React.ReactNode }) {
  const { facilities, error: facilitiesError } = await readFacilitiesResult();
  const organizationId = await activeOrganization(facilities);
  const current = facilities.find((row) => row.organization_id === organizationId);

  const [capabilities, notifications] = await Promise.all([
    organizationId ? readCachedDashboardCapabilities(organizationId) : null,
    readNotificationsSafe(),
  ]);

  const commandRoutes: CommandRoute[] = [
    ...visibleLinks(capabilities).map((link) => ({
      href: link.href,
      label: link.label,
      section: "Desk",
    })),
    ...EXTRA_COMMAND_ROUTES,
  ];

  return (
    <div className="min-h-screen w-full min-w-0 bg-surface text-ink lg:grid lg:grid-cols-[248px_minmax(0,1fr)]">
      <Nav />
      <main className="min-w-0 min-h-screen bg-surface text-ink">
        <header className="sticky top-0 z-10 border-b border-line bg-surface px-4 py-3 sm:px-8 print:hidden">
          <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-3">
            <div className="min-w-0 flex-1">
              {facilities.length > 1 ? (
                <form
                  action={switchFacility}
                  className="flex flex-wrap items-center gap-2.5"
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
                    className="max-w-full min-w-0 rounded-[var(--radius-sm)] border border-line-strong bg-sunken px-3 py-1.5 text-sm text-ink shadow-[var(--lift-sm)] transition-colors duration-150 hover:border-line-strong"
                  >
                    <option value="">Select facility…</option>
                    {facilities.map((row) => (
                      <option key={row.organization_id} value={row.organization_id}>
                        {row.name} · {row.role}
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
                  <span className="font-medium text-ink-2">Facility: {current.name}</span>
                  <span aria-hidden="true" className="text-ink-4">
                    ·
                  </span>
                  <span className="rounded-[var(--radius-sm)] border border-line-strong bg-raised px-2 py-0.5 text-[11px] font-medium text-ink-2 shadow-[var(--lift-sm)]">
                    {formatRoleLabel(current.role)}
                  </span>
                </div>
              ) : null}
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <LiveClock />
              <CommandPalette routes={commandRoutes} />
              <ShortcutsHelp />
              <NotificationBell notifications={notifications} />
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
