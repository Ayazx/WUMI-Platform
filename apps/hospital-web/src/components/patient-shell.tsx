import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRightLeft, QrCode, ShieldCheck } from "lucide-react";
import { ShellBrand } from "@/components/brand/shell-brand";
import {
  formatPatientFullName,
  readCachedMyConsents,
  readCachedPatientContext,
} from "@/components/patient/patient-data";
import { PatientProfileUnavailable } from "@/components/patient/patient-profile-unavailable";
import { PatientNavLinks } from "@/components/patient/patient-nav-links";
import { ThemeToggle } from "@/components/theme-toggle";
import { SubmitButton } from "@/components/ui/submit-button";
import { serverClaims } from "@/lib/auth/claims";
import { readFacilitiesResult } from "@/lib/facility-context";
import { createServerSupabase } from "@/lib/supabase/server";

/**
 * Dedicated Patient Web Portal shell.
 * Isolated from the staff Clinic OS shell; exposes a dual-role "Switch to Clinic OS"
 * shortcut ONLY when the signed-in account also holds active staff memberships or super_admin.
 */
export async function PatientShell({ children }: { children: React.ReactNode }) {
  const ctx = await readCachedPatientContext();
  if (!ctx) {
    redirect("/login");
  }

  const supabase = await createServerSupabase();
  const [{ facilities }, claims, consentsRes] = await Promise.all([
    readFacilitiesResult(),
    serverClaims(supabase),
    readCachedMyConsents(),
  ]);

  const hasStaffAccess =
    facilities.length > 0 || claims.role === "super_admin";

  const consentsList = Array.isArray(consentsRes.data)
    ? (consentsRes.data as { status?: string }[])
    : [];
  const pendingConsentCount = consentsList.filter(
    (c) => c.status === "proposed",
  ).length;

  const fullName = formatPatientFullName(ctx.patient, ctx.accountName ?? ctx.email);
  const profileUnavailable = !ctx.patient && Boolean(ctx.error);

  return (
    <div className="wumi-shell min-h-screen bg-surface text-ink lg:grid lg:grid-cols-[260px_minmax(0,1fr)]">
      <a href="#patient-main" className="wumi-skip-link print:hidden">Skip to patient content</a>
      <nav
        aria-label="Patient portal navigation"
        className="border-b border-line bg-band px-4 py-3 lg:sticky lg:top-0 lg:flex lg:h-screen lg:flex-col lg:border-b-0 lg:border-e lg:px-3.5 lg:py-5 print:hidden"
      >
        <div className="mb-3 flex items-center justify-between gap-2 lg:mb-5 lg:border-b lg:border-line lg:px-2 lg:pb-4">
          <ShellBrand href="/patient" label="Patient portal" />
        </div>

        <PatientNavLinks pendingConsentCount={pendingConsentCount} />
        {consentsRes.error && <p role="status" className="mt-2 text-xs text-ink-2">Access request count unavailable.</p>}

        <details className="mt-3 border-t border-line pt-2">
          <summary className="cursor-pointer rounded-[var(--radius-sm)] px-2 py-2 text-sm font-medium text-ink-2 hover:bg-hover">Account and appearance</summary>
          <div className="flex flex-wrap items-center gap-2 py-2 lg:flex-col lg:items-stretch">
            {hasStaffAccess && (
            <Link
              href="/"
              className="inline-flex items-center justify-center gap-1.5 rounded-[var(--radius-sm)] border border-tide/35 bg-raised px-3 py-1.5 text-xs font-semibold text-tide shadow-[var(--lift-sm)] transition-colors hover:bg-hover"
            >
              <ArrowRightLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Switch to Clinic OS</span>
            </Link>
          )}
          <ThemeToggle />
          <form action="/auth/signout" method="post" className="lg:w-full">
            <SubmitButton className="w-full rounded-[var(--radius-sm)] border border-line-strong bg-raised px-3 py-1.5 text-sm font-medium text-ink-2 shadow-[var(--lift-sm)] hover:bg-hover hover:text-ink">
              Sign out
            </SubmitButton>
          </form>
          </div>
        </details>
      </nav>

      <main id="patient-main" tabIndex={-1} className="min-h-screen min-w-0 bg-surface text-ink">
        <header className="wumi-shell-header sticky top-0 z-10 border-b border-line px-4 py-3 sm:px-8 print:hidden">
          <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 flex-wrap items-center gap-2 text-xs text-ink-3">
              <span
                aria-hidden="true"
                className="inline-block h-1.5 w-1.5 rounded-full bg-tide"
              />
              <span className="truncate font-medium text-ink">{fullName}</span>
              {ctx.patient?.app_id ? (
                <>
                  <span aria-hidden="true" className="text-ink-4">
                    ·
                  </span>
                  <span className="rounded-[var(--radius-sm)] border border-line-strong bg-raised px-2 py-0.5 font-mono text-[11px] font-medium tabular-nums text-ink-2 shadow-[var(--lift-sm)]">
                    {ctx.patient.app_id}
                  </span>
                </>
              ) : profileUnavailable ? null : (
                <>
                  <span aria-hidden="true" className="text-ink-4">
                    ·
                  </span>
                  <Link
                    href="/patient/profile"
                    className="inline-flex items-center font-medium text-accent-ink underline-offset-4 hover:underline"
                  >
                    Set up patient profile
                  </Link>
                </>
              )}
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <Link
                href="/patient/consents"
                className="inline-flex min-h-9 items-center gap-1.5 rounded-[var(--radius-sm)] px-2 text-xs font-medium text-ink-2 hover:bg-hover"
              >
                <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                <span>Record sharing</span>
              </Link>
              <Link
                href="/patient/card"
                aria-label="Show health card"
                className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-line-strong bg-raised px-2.5 py-1 text-xs font-medium text-ink-2 shadow-[var(--lift-sm)] transition-colors hover:bg-hover hover:text-ink"
              >
                <QrCode className="h-3.5 w-3.5 text-accent-ink" aria-hidden="true" />
                <span>Show health card</span>
              </Link>
            </div>
          </div>
        </header>

        <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-8 sm:py-8">
          {profileUnavailable ? <PatientProfileUnavailable>{children}</PatientProfileUnavailable> : children}
        </div>
      </main>
    </div>
  );
}
