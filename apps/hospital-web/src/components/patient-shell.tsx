import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRightLeft, QrCode, ShieldCheck } from "lucide-react";
import { WumiLogo } from "@/components/brand/wumi-logo";
import {
  formatPatientFullName,
  readCachedPatientContext,
} from "@/components/patient/patient-data";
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
    supabase.rpc("api_list_my_consents"),
  ]);

  const hasStaffAccess =
    facilities.length > 0 || claims.role === "super_admin";

  const consentsList = Array.isArray(consentsRes.data)
    ? (consentsRes.data as { status?: string }[])
    : [];
  const pendingConsentCount = consentsList.filter(
    (c) => c.status === "proposed",
  ).length;

  const fullName = formatPatientFullName(ctx.patient, ctx.email);
  const posture = ctx.patient?.record_sharing_posture ?? "private";

  return (
    <div className="min-h-screen bg-surface text-ink lg:grid lg:grid-cols-[260px_minmax(0,1fr)]">
      <nav
        aria-label="Patient portal navigation"
        className="border-b border-line bg-band px-4 py-3 lg:sticky lg:top-0 lg:flex lg:h-screen lg:flex-col lg:border-b-0 lg:border-e lg:px-3.5 lg:py-5 print:hidden"
      >
        <div className="mb-3 flex items-center justify-between gap-2 lg:mb-5 lg:border-b lg:border-line lg:px-2 lg:pb-4">
          <Link
            href="/patient"
            className="group flex items-center gap-2.5 rounded-[var(--radius-sm)] transition-opacity duration-150 hover:opacity-90"
          >
            <span
              aria-hidden="true"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--radius-sm)] border border-line-strong bg-raised shadow-[var(--lift-sm)] transition-transform duration-150 group-active:scale-[0.97]"
            >
              <WumiLogo variant="mark" size="sm" decorative />
            </span>
            <div className="flex flex-col leading-none">
              <span className="text-sm font-semibold uppercase tracking-[0.14em] text-ink">
                Wumi
              </span>
              <span className="mt-0.5 font-mono text-[10px] uppercase tracking-[0.06em] text-tide">
                Patient Portal
              </span>
            </div>
          </Link>
        </div>

        <PatientNavLinks pendingConsentCount={pendingConsentCount} />

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3 lg:mt-4 lg:flex-col lg:items-stretch lg:gap-2 lg:pt-4">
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
      </nav>

      <main className="min-h-screen min-w-0 bg-surface text-ink">
        <header className="sticky top-0 z-10 border-b border-line bg-surface/95 px-4 py-3 backdrop-blur-sm sm:px-8 print:hidden">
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
              ) : (
                <>
                  <span aria-hidden="true" className="text-ink-4">
                    ·
                  </span>
                  <Link
                    href="/patient/profile"
                    className="font-medium text-accent-ink underline-offset-4 hover:underline"
                  >
                    Set up patient profile
                  </Link>
                </>
              )}
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <Link
                href="/patient/consents"
                className={`inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-[0.08em] transition-colors ${
                  posture === "open"
                    ? "border-warn/40 bg-warn-surface text-warn"
                    : "border-success/35 bg-success-surface text-success"
                }`}
              >
                <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                <span>{posture === "open" ? "Open sharing" : "Private vault"}</span>
              </Link>
              <Link
                href="/patient/card"
                aria-label="Health Card"
                className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-line-strong bg-raised px-2.5 py-1 text-xs font-medium text-ink-2 shadow-[var(--lift-sm)] transition-colors hover:bg-hover hover:text-ink"
              >
                <QrCode className="h-3.5 w-3.5 text-accent-ink" aria-hidden="true" />
                <span className="hidden sm:inline">Health Card</span>
              </Link>
            </div>
          </div>
        </header>

        <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-8 sm:py-8">
          {children}
        </div>
      </main>
    </div>
  );
}
