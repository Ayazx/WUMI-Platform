import { NavLinks } from "@/components/nav-links";
import { ThemeToggle } from "@/components/theme-toggle";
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
      className="border-b border-line bg-band px-4 py-3 lg:sticky lg:top-0 lg:flex lg:h-screen lg:flex-col lg:overflow-y-auto lg:border-b-0 lg:border-e lg:px-3 lg:py-5 print:hidden"
    >
      <div className="mb-3 flex items-center justify-between gap-2 lg:mb-5 lg:border-b lg:border-line lg:px-2 lg:pb-4">
        <div className="flex items-center gap-2.5">
          <span
            aria-hidden="true"
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[var(--radius-sm)] border border-line-strong bg-raised text-accent-ink shadow-[var(--lift-sm)]"
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M3 7l3.5 10L12 9l5.5 8L21 7" />
            </svg>
          </span>
          <div className="flex flex-col leading-none">
            <span className="text-sm font-semibold tracking-[0.14em] uppercase text-ink">
              Wumi
            </span>
            <span className="mt-0.5 font-mono text-[10px] tracking-[0.06em] uppercase text-ink-3">
              Health OS
            </span>
          </div>
        </div>
      </div>

      {links.length === 0 ? (
        <p
          role="status"
          className="mb-2 rounded-[var(--radius-sm)] border border-warn/40 bg-warn-surface px-2.5 py-2 text-xs text-warn lg:flex-1"
        >
          No facility selected. Desk links are hidden; each page still checks its own authority.
        </p>
      ) : (
        <NavLinks links={links} />
      )}

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3 lg:mt-4 lg:flex-col lg:items-stretch lg:gap-2 lg:pt-4">
        <ThemeToggle />
        <form action="/auth/signout" method="post" className="lg:w-full">
          <SubmitButton className="w-full rounded-[var(--radius-sm)] border border-line-strong bg-raised px-3 py-1.5 text-sm font-medium text-ink-2 shadow-[var(--lift-sm)] hover:bg-hover hover:text-ink">
            Sign out
          </SubmitButton>
        </form>
      </div>
    </nav>
  );
}
