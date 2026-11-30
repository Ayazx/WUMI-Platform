import Link from "next/link";
import { ThemeToggle } from "@/components/theme-toggle";
import { SubmitButton } from "@/components/ui/submit-button";
import { visibleLinks, type CapabilityKey } from "@/lib/dashboard-nav";
import {
  activeOrganization,
  readCachedDashboardCapabilities,
  readFacilities,
} from "@/lib/facility-context";

function NavIcon({ name }: { name: CapabilityKey }) {
  const props = {
    width: 16,
    height: 16,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.75,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true as const,
    className:
      "shrink-0 text-ink-3 transition-colors duration-150 group-hover:text-accent-ink",
  };

  switch (name) {
    case "overview":
      return (
        <svg {...props}>
          <rect x="3" y="3" width="7" height="7" rx="1.5" />
          <rect x="14" y="3" width="7" height="7" rx="1.5" />
          <rect x="14" y="14" width="7" height="7" rx="1.5" />
          <rect x="3" y="14" width="7" height="7" rx="1.5" />
        </svg>
      );
    case "reception":
      return (
        <svg {...props}>
          <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
          <circle cx="9" cy="7" r="4" />
          <path d="M19 8v6" />
          <path d="M22 11h-6" />
        </svg>
      );
    case "queue":
      return (
        <svg {...props}>
          <path d="M8 6h13" />
          <path d="M8 12h13" />
          <path d="M8 18h13" />
          <circle cx="3.5" cy="6" r="1" />
          <circle cx="3.5" cy="12" r="1" />
          <circle cx="3.5" cy="18" r="1" />
        </svg>
      );
    case "schedule":
      return (
        <svg {...props}>
          <rect x="3" y="4" width="18" height="18" rx="2" />
          <path d="M16 2v4" />
          <path d="M8 2v4" />
          <path d="M3 10h18" />
        </svg>
      );
    case "worklist":
      return (
        <svg {...props}>
          <rect x="8" y="2" width="8" height="4" rx="1" />
          <path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" />
          <path d="M9 12h6" />
          <path d="M9 16h4" />
        </svg>
      );
    case "billing":
      return (
        <svg {...props}>
          <path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z" />
          <path d="M8 9h8" />
          <path d="M8 13h6" />
        </svg>
      );
    case "rails":
      return (
        <svg {...props}>
          <path d="M8 3 4 7l4 4" />
          <path d="M4 7h16" />
          <path d="m16 21 4-4-4-4" />
          <path d="M20 17H4" />
        </svg>
      );
    case "lab":
      return (
        <svg {...props}>
          <path d="M9 3h6" />
          <path d="M10 3v6.5L5.2 18a2 2 0 0 0 1.7 3h10.2a2 2 0 0 0 1.7-3L14 9.5V3" />
          <path d="M7.5 14.5h9" />
        </svg>
      );
    case "pharmacy":
      return (
        <svg {...props}>
          <path d="m10.5 20.5 10-10a4.95 4.95 0 1 0-7-7l-10 10a4.95 4.95 0 1 0 7 7Z" />
          <path d="m8.5 8.5 7 7" />
        </svg>
      );
    case "merge":
      return (
        <svg {...props}>
          <circle cx="18" cy="18" r="3" />
          <circle cx="6" cy="6" r="3" />
          <path d="M6 21V9a9 9 0 0 0 9 9" />
        </svg>
      );
    case "operations":
      return (
        <svg {...props}>
          <path d="M22 12h-4l-3 9L9 3l-3 9H2" />
        </svg>
      );
    case "sessions":
      return (
        <svg {...props}>
          <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z" />
          <path d="m9 12 2 2 4-4" />
        </svg>
      );
    case "outbox":
      return (
        <svg {...props}>
          <polyline points="22 12 16 12 14 15 10 15 8 12 2 12" />
          <path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11Z" />
        </svg>
      );
    default:
      return (
        <svg {...props}>
          <circle cx="12" cy="12" r="4" />
        </svg>
      );
  }
}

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
              Workstation
            </span>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1 lg:flex-1 lg:flex-col lg:items-stretch lg:gap-0.5">
        {links.length === 0 && (
          <p
            role="status"
            className="mb-2 rounded-[var(--radius-sm)] border border-warn/40 bg-warn-surface px-2.5 py-2 text-xs text-warn"
          >
            No facility selected. Desk links are hidden; each page still checks its own authority.
          </p>
        )}
        {links.map((link) => (
          <Link
            key={link.key}
            href={link.href}
            className="group flex items-center gap-2.5 rounded-[var(--radius-sm)] px-2.5 py-1.5 text-sm font-medium text-ink-2 transition-[background-color,color] duration-150 ease-[var(--ease-out-expo)] hover:bg-hover hover:text-ink lg:px-3 lg:py-2"
          >
            <NavIcon name={link.key} />
            <span>{link.label}</span>
          </Link>
        ))}
      </div>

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
