import { redirect } from "next/navigation";
import { welcomePath } from "@/lib/patient-onboarding.mjs";
import { readOnboardingState } from "@/lib/patient-onboarding-state";
import { createServerSupabase } from "@/lib/supabase/server";

export const instant = false;

/** /patient/welcome opens whichever step the server says is next. */
export default async function WelcomePage() {
  const state = await readOnboardingState(await createServerSupabase());
  redirect(state ? welcomePath(state.next_step) : "/patient/welcome/question");
}
