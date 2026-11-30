import Link from "next/link";
import { SubmitButton } from "@/components/ui/submit-button";
import { visibleLinks } from "@/lib/dashboard-nav";
import {
  activeOrganization,
  readCachedDashboardCapabilities,
  readFacilities,
} from "@/lib/facility-context";

/**
 * ADR-0016 — mounted once by the shell. Links come from the database capability
 * set at the actively selected organization. A hidden link is a courtesy only —
 * every route keeps its own RPC gate.
 */
export async function Nav() {
  const organizationId = await activeOrganization(await readFacilities());
  const capabilities = organizationId
    ? await readCachedDashboardCapabilities(organizationId)
    : null;
  const links = visibleLinks(capabilities);

  return (
    <nav
      aria-label="Main"
      className="mb-8 flex flex-wrap items-center gap-1 border-b border-line pb-3"
    >
      <span className="me-4 text-xs font-medium uppercase tracking-[0.2em] text-accent-ink">
        Wumi
      </span>
      {links.length === 0 && (
        <p role="status" className="me-3 text-xs text-warn">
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
      <form action="/auth/signout" method="post" className="ms-auto">
        <SubmitButton className="rounded-[var(--radius-sm)] border border-line-strong px-3 py-1.5 text-sm text-ink-2 hover:bg-raised">
          Sign out
        </SubmitButton>
      </form>
    </nav>
  );
}
