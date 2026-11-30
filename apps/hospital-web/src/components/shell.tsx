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
 * and sign-out. Visual tokens are unchanged from the per-page chrome.
 */
export async function Shell({ children }: { children: React.ReactNode }) {
  const { facilities, error: facilitiesError } = await readFacilitiesResult();
  const organizationId = await activeOrganization(facilities);
  const current = facilities.find((row) => row.organization_id === organizationId);

  return (
    <main className="min-h-screen bg-surface p-4 text-ink sm:p-8">
      <Nav />
      {facilitiesError && <Banner tone="danger">{refusal(facilitiesError)}</Banner>}
      {facilities.length > 1 ? (
        <form
          action={switchFacility}
          className="mb-6 flex flex-wrap items-end gap-3 border-b border-line pb-3"
        >
          <label className="text-xs text-ink-3" htmlFor="active-facility">
            Facility
          </label>
          <select
            id="active-facility"
            name="organizationId"
            defaultValue={organizationId ?? ""}
            className="max-w-full rounded-[var(--radius-sm)] border border-line-strong bg-surface px-3 py-1.5 text-sm"
          >
            <option value="">Select facility…</option>
            {facilities.map((row) => (
              <option key={row.organization_id} value={row.organization_id}>
                {row.name} · {row.role}
              </option>
            ))}
          </select>
          <SubmitButton className="rounded-[var(--radius-sm)] bg-accent px-4 py-1.5 text-sm font-medium text-ink hover:bg-accent-hover">
            Switch facility
          </SubmitButton>
        </form>
      ) : current ? (
        <div className="mb-6 flex flex-wrap items-center gap-2 text-xs text-ink-3">
          <span>Facility: {current.name}</span>
          <span aria-hidden="true" className="text-ink-4">
            ·
          </span>
          <span className="rounded-[var(--radius-sm)] border border-line-strong bg-raised px-2 py-0.5 text-[11px] font-medium text-ink-2">
            {formatRoleLabel(current.role)}
          </span>
        </div>
      ) : null}
      {children}
    </main>
  );
}
