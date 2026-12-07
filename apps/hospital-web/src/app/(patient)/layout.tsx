import { Suspense } from "react";
import { cookies } from "next/headers";
import "./patient-forms.css";
import { PatientShell } from "@/components/patient-shell";
import { FirstRunRedirect } from "@/components/patient/first-run-redirect";
import { WELCOME_LATER_COOKIE } from "@/lib/patient-onboarding.mjs";
import { readOnboardingState } from "@/lib/patient-onboarding-state";
import { createServerSupabase } from "@/lib/supabase/server";
import { readOnboarding } from "@/app/(onboarding)/practice/setup/data";

async function FirstRunCheck() {
  if ((await cookies()).get(WELCOME_LATER_COOKIE)) return null;
  const supabase = await createServerSupabase();
  const state = await readOnboardingState(supabase);
  if (state?.next_step !== "answer_entry_question") return null;
  // wave13:integration: a doctor or dentist who applied from /join is sent to "Your practice" on /patient, not the patient welcome.
  if ((await readOnboarding(supabase)).data?.eligible) return null;
  return <FirstRunRedirect />;
}

export default function PatientPortalLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-surface p-8 text-sm text-ink-3">
          Loading your Wumi Health portal…
        </div>
      }
    >
      {/* Its own boundary: two onboarding reads must not hold back the shell and the page. */}
      <Suspense fallback={null}>
        <FirstRunCheck />
      </Suspense>
      <PatientShell>{children}</PatientShell>
    </Suspense>
  );
}
