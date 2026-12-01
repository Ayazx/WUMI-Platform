"use client";

import type { ReactNode } from "react";
import { ArrowLeft } from "lucide-react";
import { AuroraBackdrop } from "@/components/brand/aurora-backdrop";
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
  swell?: number;
};

/**
 * Shared split-screen auth portal shell for `/login`, `/login/mfa`,
 * `/login/forgot-password`, `/login/reset-password`, and `/register`.
 * Hosts the live WebGL2 Aurora backdrop on the left operational column and
 * inherits the website Dark/Light theme with zero theme switcher controls.
 */
export function AuthPortalShell({
  eyebrow,
  heading,
  subcopy,
  leftContent,
  children,
  swell = 0.35,
}: AuthPortalShellProps) {
  return (
    <main className="grid min-h-screen bg-surface lg:grid-cols-[1.1fr_1fr]">
      <section className="relative hidden flex-col justify-between overflow-hidden border-e border-line px-12 py-10 lg:flex xl:px-16">
        <AuroraBackdrop swell={swell} />

        <div className="relative z-10 flex h-full flex-col justify-between">
          <div className="flex items-center justify-between gap-4">
            <a
              href={WUMI_SITE_URL}
              className="inline-flex items-center focus-visible:rounded-[var(--radius-sm)]"
            >
              <WumiLogo variant="full" size="md" />
            </a>
            <a
              href={WUMI_SITE_URL}
              className="inline-flex items-center gap-1.5 rounded-full border border-line-strong bg-raised/75 px-3 py-1.5 font-mono text-[11px] font-medium text-ink-2 backdrop-blur-md transition-colors duration-150 hover:border-accent-ink/50 hover:bg-raised hover:text-ink"
            >
              <ArrowLeft className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span>wumihealth.com</span>
            </a>
          </div>

          <div className="wumi-enter my-auto max-w-lg py-10">
            <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-accent-ink">
              {eyebrow}
            </p>
            <h2 className="mt-3 text-balance text-3xl font-semibold leading-[1.15] tracking-tight text-ink xl:text-[2.125rem]">
              {heading}
            </h2>
            <p className="mt-3.5 text-sm leading-relaxed text-ink-2">
              {subcopy}
            </p>

            {leftContent && <div className="mt-7">{leftContent}</div>}
          </div>

          <footer className="flex flex-wrap items-center gap-x-3.5 gap-y-2 border-t border-line/70 pt-5 text-xs text-ink-3">
            <a
              href={WUMI_SITE_URL}
              className="inline-flex items-center gap-1 font-medium text-ink-2 transition-colors duration-150 hover:text-ink"
            >
              <ArrowLeft className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span>Back to wumihealth.com</span>
            </a>
            <span aria-hidden="true" className="text-ink-4">
              ·
            </span>
            <a
              href={`${WUMI_SITE_URL}/security`}
              className="transition-colors duration-150 hover:text-ink"
            >
              Security
            </a>
            <span aria-hidden="true" className="text-ink-4">
              ·
            </span>
            <a
              href={`${WUMI_SITE_URL}/contact`}
              className="transition-colors duration-150 hover:text-ink"
            >
              Support
            </a>
          </footer>
        </div>
      </section>

      <section className="flex flex-col items-center justify-center bg-surface px-6 py-10 sm:px-10">
        <div className="mb-7 flex w-full max-w-md items-center justify-between gap-3 lg:hidden">
          <a
            href={WUMI_SITE_URL}
            className="inline-flex items-center focus-visible:rounded-[var(--radius-sm)]"
          >
            <WumiLogo variant="full" size="sm" />
          </a>
          <a
            href={WUMI_SITE_URL}
            className="inline-flex items-center gap-1 rounded-full border border-line-strong bg-raised px-2.5 py-1 font-mono text-[11px] font-medium text-ink-2 transition-colors duration-150 hover:text-ink"
          >
            <ArrowLeft className="h-3 w-3 shrink-0" aria-hidden="true" />
            <span>wumihealth.com</span>
          </a>
        </div>

        {children}

        <footer className="mt-6 flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 text-xs text-ink-3 lg:hidden">
          <a
            href={WUMI_SITE_URL}
            className="font-medium text-ink-2 transition-colors hover:text-ink"
          >
            ← Back to wumihealth.com
          </a>
          <span aria-hidden="true" className="text-ink-4">
            ·
          </span>
          <a
            href={`${WUMI_SITE_URL}/security`}
            className="transition-colors hover:text-ink"
          >
            Security
          </a>
          <span aria-hidden="true" className="text-ink-4">
            ·
          </span>
          <a
            href={`${WUMI_SITE_URL}/contact`}
            className="transition-colors hover:text-ink"
          >
            Support
          </a>
        </footer>
      </section>
    </main>
  );
}
