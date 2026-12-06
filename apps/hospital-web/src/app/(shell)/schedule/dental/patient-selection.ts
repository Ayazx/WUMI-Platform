import type { SupabaseClient } from "@supabase/supabase-js";
import { findSchedulePatient, type SchedulePatient } from "@/lib/schedule-selection";

export async function findDentalPatient(supabase: SupabaseClient, selector: string): Promise<{
  data: (SchedulePatient & { found?: boolean }) | null;
  error: { message: string } | null;
}> {
  const digits = /^(?:\d{13}|\d{5}-\d{7}-\d)$/.test(selector) ? selector.replace(/\D/g, "") : "";
  const result = await supabase.rpc("api_lookup_patient_demographics", {
    p_cnic: digits || null,
    p_card_token: digits ? null : selector,
  });
  if (result.error?.message === "not_authorized") return findSchedulePatient(supabase, selector);
  if (result.error || !Array.isArray(result.data)) return { data: null, error: result.error };
  if (result.data.length > 1) {
    return { data: null, error: { message: "patient_match_ambiguous" } };
  }
  const [match] = result.data as SchedulePatient[];
  return { data: match ? { ...match, found: true } : null, error: null };
}
