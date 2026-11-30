import { Nav } from "@/components/nav";
import { Banner } from "@/components/ui/banner";
import { SubmitButton } from "@/components/ui/submit-button";
import { formatRoleLabel } from "@/components/workspaces/workspace-ui";
import { refusal } from "@/lib/errors";
import { activeOrganization, readFacilitiesResult } from "@/lib/facility-context";
import { switchFacility } from "@/lib/facility-actions";

/**
 * ADR-0016 Phase 2 — one shell for every protected route. Pages own data and
 * their loading/empty/error states; the shell owns brand, tenant context, nav
 * and sign-out.
 */
export async function Shell({ children }: { children: React.ReactNode }) {
  const { facilities, error: facilitiesError } = await readFacilitiesResult();
  const organizationId = await activeOrganization(facilities);
  const current = facilities.find((row) => row.organization_id === organizationId);

  return (
    <div className="min-h-screen bg-surface text-ink lg:grid lg:grid-cols-[248px_minmax(0,1fr)]">
      <Nav />
      <main className="min-w-0 min-h-screen bg-surface text-ink">
        {(facilities.length > 1 || current) && (
          <header className="sticky top-0 z-10 border-b border-line bg-surface px-4 py-3 sm:px-8 print:hidden">
            <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-3">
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
          </header>
        )}
        <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-8 sm:py-8">
          {facilitiesError && <Banner tone="danger">{refusal(facilitiesError)}</Banner>}
          {children}
        </div>
      </main>
    </div>
  );
}
