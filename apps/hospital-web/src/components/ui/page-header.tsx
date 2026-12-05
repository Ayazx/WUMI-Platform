import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowLeft } from "lucide-react";

type PageHeaderProps = {
  title: string;
  subtitle?: string;
  kicker?: string;
  backHref?: string;
  backLabel?: string;
  actions?: ReactNode;
};

/**
 * Canonical Health OS page header: optional back breadcrumb, monospace kicker,
 * clear h1, concise subtitle, and right-aligned action bar.
 */
export function PageHeader({
  title,
  subtitle,
  kicker,
  backHref,
  backLabel,
  actions,
}: PageHeaderProps) {
  return (
    <header className="mb-5 border-b border-line pb-4 sm:mb-8 sm:pb-6">
      {backHref && backLabel ? (
        <Link
          href={backHref}
          className="print:hidden mb-3 inline-flex items-center gap-1.5 text-xs font-medium text-ink-3 transition-colors hover:text-ink"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{backLabel}</span>
        </Link>
      ) : null}
      <div className="flex flex-col items-start gap-3 sm:flex-row sm:flex-wrap sm:items-end sm:justify-between sm:gap-4">
        <div className="min-w-0">
          {kicker && (
            <p className="mb-1.5 font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-accent-ink">
              {kicker}
            </p>
          )}
          <h1 className="break-words text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
            {title}
          </h1>
          {subtitle && (
            <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-ink-3">
              {subtitle}
            </p>
          )}
        </div>
        {actions && <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2.5">{actions}</div>}
      </div>
    </header>
  );
}
