import Link from "next/link";
import {
  readDashboardCapabilities,
  readMyFacilities,
  resolveOrganizationId,
  visibleLinks,
} from "@/lib/dashboard-nav";
import { createServerSupabase } from "@/lib/supabase/server";

/**
 * ADR-0016 Phase 1. Pages still mount this component; the links themselves come
 * from the database capability set at one membership-resolved organization.
 * A hidden link is a courtesy only — every route keeps its own RPC gate.
 */
export async function Nav() {
  const supabase = await createServerSupabase();
  const organizationId = resolveOrganizationId(await readMyFacilities(supabase));
  const capabilities = organizationId
    ? await readDashboardCapabilities(supabase, organizationId)
    : null;
  const links = visibleLinks(capabilities);

  return (
    <nav
      aria-label="Main"
      className="mb-8 flex flex-wrap items-center gap-1 border-b border-line pb-3"
    >
      <span className="mr-4 text-xs font-medium uppercase tracking-[0.2em] text-accent-ink">
        Wumi
      </span>
      {links.length === 0 && (
        <p role="status" className="mr-3 text-xs text-warn">
          No facility selected. Desk links are hidden; each page still checks its own authority.
        </p>
      )}
      {links.map((link) => (
        <Link
          key={link.key}
          href={link.href}
          className="rounded-[var(--radius-sm)] px-3 py-1.5 text-sm text-ink-2 hover:bg-raised hover:text-ink"
        >
          {link.label}
        </Link>
      ))}
      <form action="/auth/signout" method="post" className="ml-auto">
        <button
          type="submit"
          className="rounded-[var(--radius-sm)] border border-line-strong px-3 py-1.5 text-sm text-ink-2 hover:bg-raised"
        >
          Sign out
        </button>
      </form>
    </nav>
  );
}
