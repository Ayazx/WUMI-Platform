import { Suspense } from "react";
import { cookies } from "next/headers";
import "./patient-forms.css";
import { PatientShell } from "@/components/patient-shell";
import { FirstRunRedirect } from "@/components/patient/first-run-redirect";
import { WELCOME_LATER_COOKIE } from "@/lib/patient-onboarding.mjs";
import { readOnboardingState } from "@/lib/patient-onboarding-state";
import { createServerSupabase } from "@/lib/supabase/server";

async function FirstRunCheck() {
  if ((await cookies()).get(WELCOME_LATER_COOKIE)) return null;
  const state = await readOnboardingState(await createServerSupabase());
  return state?.next_step === "answer_entry_question" ? <FirstRunRedirect /> : null;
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
      <FirstRunCheck />
      <PatientShell>{children}</PatientShell>
    </Suspense>
  );
}
