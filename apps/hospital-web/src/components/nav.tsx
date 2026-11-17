import Link from "next/link";
import {
  readDashboardCapabilities,
  visibleLinks,
} from "@/lib/dashboard-nav";
import { activeOrganization, readFacilities } from "@/lib/facility-context";
import { createServerSupabase } from "@/lib/supabase/server";

/**
 * ADR-0016 — mounted once by the shell. Links come from the database capability
 * set at the actively selected organization. A hidden link is a courtesy only —
 * every route keeps its own RPC gate.
 */
export async function Nav() {
  const supabase = await createServerSupabase();
  const organizationId = await activeOrganization(await readFacilities(supabase));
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
        <p className="mr-3 text-xs text-warn" data-testid="nav-notice">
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
