import { Suspense } from "react";
import { ShellBrand } from "@/components/brand/shell-brand";
import { SubmitButton } from "@/components/ui/submit-button";
import { createServerSupabase } from "@/lib/supabase/server";

/**
 * Signed-in pages for people who do not belong to a facility yet (practitioner applicants,
 * new facility owners). Unlike (shell) there is no facility gate: a pending applicant has
 * no membership, and (shell) would send them to /patient.
 */
async function OnboardingGate({ children }: { children: React.ReactNode }) {
  await createServerSupabase(); // redirects to /login or /login/mfa when the session is not good enough
  return (
    <div className="wumi-shell min-h-screen bg-surface text-ink">
      <a href="#onboarding-main" className="wumi-skip-link print:hidden">Skip to content</a>
      <header className="border-b border-line bg-band px-4 py-3 sm:px-8 print:hidden">
        <div className="mx-auto flex w-full max-w-4xl items-center justify-between gap-3">
          <ShellBrand href="/" label="Getting started" />
          <form action="/auth/signout" method="post">
            <SubmitButton className="rounded-[var(--radius-sm)] border border-line-strong bg-raised px-3 py-1.5 text-sm font-medium text-ink-2 shadow-[var(--lift-sm)] hover:bg-hover hover:text-ink">
              Sign out
            </SubmitButton>
          </form>
        </div>
      </header>
      <main id="onboarding-main" tabIndex={-1} className="mx-auto w-full max-w-4xl px-4 py-8 sm:px-8">
        {children}
      </main>
    </div>
  );
}

export default function OnboardingLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<div role="status" className="min-h-screen bg-surface p-8 text-sm text-ink-3">Loading…</div>}>
      <OnboardingGate>{children}</OnboardingGate>
    </Suspense>
  );
}
