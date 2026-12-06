import Link from "next/link";
import { ShellBrand } from "@/components/brand/shell-brand";
import { NavLinks } from "@/components/nav-links";
import { ShortcutsHelp } from "@/components/shortcuts-help";
import { ThemeToggle } from "@/components/theme-toggle";
import { SubmitButton } from "@/components/ui/submit-button";
import type { WorkstationDestination } from "@/lib/dashboard-nav";

export function Nav({ links, hasPatientAccount }: { links: readonly WorkstationDestination[]; hasPatientAccount: boolean }) {
  return (
    <nav
      aria-label="Main"
      className="border-b border-line bg-band px-4 py-3 lg:sticky lg:top-0 lg:flex lg:h-screen lg:flex-col lg:overflow-y-auto lg:border-b-0 lg:border-e lg:px-3 lg:py-5 print:hidden"
    >
      <div className="mb-3 flex items-center justify-between gap-2 lg:mb-5 lg:border-b lg:border-line lg:px-2 lg:pb-4">
        <ShellBrand href="/" label="Clinic OS" />
      </div>

      <NavLinks links={links} />

      <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-line pt-2 lg:flex-col lg:items-stretch">
        {hasPatientAccount && <Link href="/patient" className="rounded-[var(--radius-sm)] px-3 py-2 text-sm font-medium text-accent-ink hover:bg-hover">
          Switch to patient portal
        </Link>}
        <Link href="/staff/profile" className="rounded-[var(--radius-sm)] px-3 py-2 text-sm font-medium text-ink-2 hover:bg-hover">My profile</Link>
        <details>
          <summary className="cursor-pointer rounded-[var(--radius-sm)] px-2 py-2 text-sm font-medium text-ink-2 hover:bg-hover">Appearance & help</summary>
          <div className="space-y-2 p-2">
            <ThemeToggle />
            <ShortcutsHelp />
          </div>
        </details>
        <form action="/auth/signout" method="post" className="lg:w-full">
          <SubmitButton className="w-full rounded-[var(--radius-sm)] border border-line-strong bg-raised px-3 py-1.5 text-sm font-medium text-ink-2 shadow-[var(--lift-sm)] hover:bg-hover hover:text-ink">
            Sign out
          </SubmitButton>
        </form>
      </div>
    </nav>
  );
}
