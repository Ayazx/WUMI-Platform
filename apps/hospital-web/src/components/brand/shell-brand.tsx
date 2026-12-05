import Link from "next/link";
import { WumiLogo } from "./wumi-logo";

export function ShellBrand({ href, label }: { href: string; label: string }) {
  return (
    <Link href={href} aria-label={`Wumi Health · ${label} home`}
      className="inline-flex min-h-11 items-center gap-3 rounded-[var(--radius-sm)]">
      <WumiLogo variant="full" decorative className="wumi-site-wordmark" />
      <span className="border-s border-line-strong ps-3 text-sm font-medium text-ink-2">{label}</span>
    </Link>
  );
}
