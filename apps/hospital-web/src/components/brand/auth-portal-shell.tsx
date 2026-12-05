import type { ReactNode } from "react";
import { ArrowUpRight } from "lucide-react";
import { WumiLogo } from "@/components/brand/wumi-logo";

export const WUMI_SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL ?? "https://wumihealth.com"
).replace(/\/+$/, "");

type AuthPortalShellProps = {
  eyebrow: string;
  heading: string;
  subcopy: string;
  leftContent?: ReactNode;
  children: ReactNode;
};

export function AuthPortalShell({ eyebrow, heading, subcopy, leftContent, children }: AuthPortalShellProps) {
  return (
    <div className="wumi-auth flex min-h-dvh flex-col">
      <a className="wumi-skip-link" href="#account-form">Skip to account form</a>
      <header className="wumi-auth-header relative z-10 border-b border-line">
        <div className="mx-auto flex min-h-16 max-w-7xl items-center justify-between gap-4 px-5 sm:min-h-[72px] sm:px-10 lg:px-14">
          <a href={WUMI_SITE_URL} aria-label="Wumi Health home" className="inline-flex min-h-11 items-center rounded-[var(--radius-sm)]">
            <WumiLogo variant="full" decorative className="wumi-site-wordmark" />
          </a>
          <a href={WUMI_SITE_URL} className="inline-flex min-h-11 items-center gap-2 rounded-[var(--radius-sm)] text-sm font-medium text-ink-2 hover:text-tide">
            wumihealth.com <ArrowUpRight aria-hidden="true" className="size-4" />
          </a>
        </div>
      </header>
      <main className="wumi-auth-stage flex flex-1 items-center">
        <div className="mx-auto grid w-full max-w-7xl items-center gap-8 px-5 py-9 sm:px-10 sm:py-14 lg:grid-cols-[1.05fr_1fr] lg:gap-16 lg:px-14 lg:py-16">
          <div className="hidden min-w-0 max-w-xl lg:block">
            <p className="font-mono text-xs font-medium uppercase tracking-[.1em] text-tide">{eyebrow}</p>
            <h2 className="mt-4 text-[clamp(2.75rem,4.7vw,4.5rem)] leading-[1.02]">{heading}</h2>
            <p className="mt-5 max-w-[46ch] text-lg leading-relaxed text-ink-2">{subcopy}</p>
            {leftContent && <div className="mt-6">{leftContent}</div>}
          </div>
          <div id="account-form" tabIndex={-1} className="mx-auto w-full min-w-0 max-w-md">{children}</div>
        </div>
      </main>
      <footer className="border-t border-line bg-surface">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-6 px-5 py-2 sm:px-10 lg:px-14">
          <a href={`${WUMI_SITE_URL}/security`} className="inline-flex min-h-11 items-center text-sm text-ink-2 hover:text-tide">Security</a>
          <a href={`${WUMI_SITE_URL}/contact`} className="inline-flex min-h-11 items-center text-sm text-ink-2 hover:text-tide">Support</a>
        </div>
      </footer>
    </div>
  );
}
