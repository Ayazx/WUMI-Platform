import { Nav } from "@/components/nav";
import { Button } from "@/components/ui/button";
import { readFacilities, activeOrganization } from "@/lib/facility-context";
import { switchFacility } from "@/lib/facility-actions";
import { createServerSupabase } from "@/lib/supabase/server";

/**
 * ADR-0016 Phase 2 — one shell for every protected route. Pages own data and
 * their loading/empty/error states; the shell owns brand, tenant context, nav
 * and sign-out. Visual tokens are unchanged from the per-page chrome.
 */
export async function Shell({ children }: { children: React.ReactNode }) {
  const facilities = await readFacilities(await createServerSupabase());
  const organizationId = await activeOrganization(facilities);
  const current = facilities.find((row) => row.organization_id === organizationId);

  return (
    <main className="min-h-screen bg-surface p-8 text-ink">
      <Nav />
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
            className="rounded-[var(--radius-sm)] border border-line-strong bg-surface px-3 py-1.5 text-sm"
          >
            {facilities.map((row) => (
              <option key={row.organization_id} value={row.organization_id}>
                {row.name} · {row.role}
              </option>
            ))}
          </select>
          <Button type="submit">Switch facility</Button>
        </form>
      ) : current ? (
        <p className="mb-6 text-xs text-ink-3">Facility: {current.name}</p>
      ) : null}
      {children}
    </main>
  );
}
