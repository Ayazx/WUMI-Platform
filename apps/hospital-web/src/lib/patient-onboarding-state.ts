import type { OnboardingState } from "@/lib/patient-onboarding.mjs";
import type { createServerSupabase } from "@/lib/supabase/server";

export type Supabase = Awaited<ReturnType<typeof createServerSupabase>>;

/** The server-computed branch state (WAVE13-CONTRACTS.md §3.1), or null when it cannot be read. */
export async function readOnboardingState(supabase: Supabase): Promise<OnboardingState | null> {
  const { data, error } = await supabase.rpc("api_get_my_onboarding_state");
  if (error || !data || typeof data !== "object") return null;
  return data as OnboardingState;
}
