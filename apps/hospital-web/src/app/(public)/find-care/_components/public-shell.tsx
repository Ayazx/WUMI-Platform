import Link from "next/link";
import type { ReactNode } from "react";
import { WUMI_SITE_URL } from "@/components/brand/auth-portal-shell";
import { WumiLogo } from "@/components/brand/wumi-logo";

/**
 * Signed-out shell for the public directory (and Track 6's lab pages): the website's
 * graphite/ice canvas, lime action, tide focus. No ThemeToggle, no workstation chrome.
 */
export function PublicShell({ children }: { children: ReactNode }) {
  return (
    <div className="wumi-auth flex min-h-dvh flex-col">
      <a className="wumi-skip-link" href="#main">Skip to content</a>
      <header className="wumi-auth-header sticky top-0 z-20 border-b border-line">
        <nav aria-label="Main" className="mx-auto flex min-h-16 max-w-6xl flex-wrap items-center justify-between gap-x-4 gap-y-1 px-5 sm:px-8">
          <a href={WUMI_SITE_URL} aria-label="Wumi Health home" className="inline-flex min-h-11 items-center rounded-[var(--radius-sm)]">
            <WumiLogo variant="full" decorative className="wumi-site-wordmark" />
          </a>
          <div className="flex items-center gap-1 sm:gap-3">
            <Link href="/find-care" className="inline-flex min-h-11 items-center rounded-[var(--radius-sm)] px-2 text-sm font-medium text-ink-2 hover:text-tide">
              Find care
            </Link>
            <Link href="/join" className="hidden min-h-11 items-center rounded-[var(--radius-sm)] px-2 text-sm font-medium text-ink-2 hover:text-tide sm:inline-flex">
              For doctors
            </Link>
            <Link href="/login" className="inline-flex min-h-11 items-center rounded-full border border-line-strong px-4 text-sm font-medium text-ink hover:border-tide">
              Sign in
            </Link>
          </div>
        </nav>
      </header>
      <main id="main" tabIndex={-1} className="mx-auto w-full max-w-6xl flex-1 px-5 py-8 sm:px-8 sm:py-12">
        {children}
      </main>
      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-5 py-5 text-xs leading-relaxed text-ink-3 sm:px-8">
          <p>
            Wumi lists only doctors and dentists whose PMDC registration a person at Wumi has checked, and clinics whose licence
            has been checked. Listings are in order of the next open time, then place, then name. Nobody pays to be higher.
          </p>
          <p>
            In an emergency, do not book online. Go to the nearest emergency department, or call Edhi 115 (or Rescue 1122 in Punjab and Khyber Pakhtunkhwa).
          </p>
          <div className="flex flex-wrap gap-4">
            <a href={`${WUMI_SITE_URL}/security`} className="inline-flex min-h-11 items-center hover:text-tide">Privacy and security</a>
            <a href={`${WUMI_SITE_URL}/contact`} className="inline-flex min-h-11 items-center hover:text-tide">Report a listing</a>
          </div>
        </div>
      </footer>
    </div>
  );
}

/** "Coming soon" for when the directory flag is off: no listings, and never indexed. */
export function DirectoryComingSoon() {
  return (
    <div className="mx-auto max-w-xl py-16 text-center">
      {/* React 19 hoists this into <head>: nothing is indexed while the directory is off. */}
      <meta name="robots" content="noindex, nofollow" />
      <p className="font-mono text-xs font-medium uppercase tracking-[.1em] text-tide">Find care</p>
      <h1 className="mt-3">The Wumi care directory is coming soon</h1>
      <p className="mt-4 text-ink-2">
        We are checking each doctor, dentist and clinic before they appear here. If you already go to a Wumi clinic, sign in to book with them.
      </p>
      <Link href="/login" className="mt-6 inline-flex min-h-12 items-center rounded-full bg-accent px-6 text-sm font-semibold text-accent-fg hover:bg-accent-hover">
        Sign in to book
      </Link>
    </div>
  );
}
