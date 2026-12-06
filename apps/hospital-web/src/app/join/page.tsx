import type { Metadata } from "next";
import Link from "next/link";
import { Building2, Smile, Stethoscope } from "lucide-react";
import { AuthPortalShell } from "@/components/brand/auth-portal-shell";

export const metadata: Metadata = { title: "Join as a provider" };

const OPTIONS = [
  {
    href: "/join/doctor",
    icon: Stethoscope,
    title: "I am a specialist doctor with my own clinic",
    body: "PMDC-registered specialist running a solo practice.",
  },
  {
    href: "/join/dentist",
    icon: Smile,
    title: "I am a specialist dentist with my own practice",
    body: "PMDC-registered dental specialist running a solo practice.",
  },
  {
    href: "/join/organization",
    icon: Building2,
    title: "I run a clinic, hospital or lab with a team",
    body: "More than one doctor, or reception, lab or pharmacy staff.",
  },
] as const;

export default function JoinPage() {
  return (
    <AuthPortalShell
      eyebrow="FOR PROVIDERS"
      heading="Practise on Wumi."
      subcopy="Verified against PMDC, booked by patients, and run from one workstation. Choose how you practise."
    >
      <div className="wumi-enter w-full max-w-md rounded-[var(--radius-lg)] border border-line bg-raised p-5 shadow-[var(--lift-md)] sm:p-8">
        <p className="font-mono text-[11px] font-medium uppercase tracking-[0.18em] text-accent-ink">Wumi Health</p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-ink">How do you practise?</h1>
        <ul className="mt-6 space-y-3">
          {OPTIONS.map(({ href, icon: Icon, title, body }) => (
            <li key={href}>
              <Link
                href={href}
                className="flex items-start gap-3 rounded-[var(--radius-md)] border border-line bg-sunken/40 p-4 transition-colors hover:border-accent-ink hover:bg-hover"
              >
                <Icon className="mt-0.5 h-5 w-5 shrink-0 text-accent-ink" aria-hidden="true" />
                <span>
                  <span className="block text-sm font-semibold text-ink">{title}</span>
                  <span className="mt-0.5 block text-xs text-ink-3">{body}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
        <p className="mt-6 flex items-center justify-between gap-2 border-t border-line pt-4 text-xs text-ink-3">
          <span>Looking for care?</span>
          <Link href="/register" className="font-medium text-accent-ink hover:underline">Create a patient account</Link>
        </p>
      </div>
    </AuthPortalShell>
  );
}
