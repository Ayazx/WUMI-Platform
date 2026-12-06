import { cookies } from "next/headers";
import type { SupabaseClient } from "@supabase/supabase-js";
import { openSelection } from "./selection-cookie";

export const SCHEDULE_PATIENT_COOKIE = "wumi_schedule_patient";
export type SchedulePatient = { patient_id: string; app_id: string; given_name: string; family_name: string; gender: string; birth_date?: string | null; birth_year?: number | null };
export async function findSchedulePatient(supabase: SupabaseClient, value: string) {
  const digits = /^(?:\d{13}|\d{5}-\d{7}-\d)$/.test(value) ? value.replace(/\D/g, "") : "";
  return supabase.rpc("api_lookup_patient", { p_cnic: digits || null, p_card_token: digits ? null : value });
}
export async function readSchedulePatient(
  supabase: SupabaseClient,
  facility: string,
  findPatient: (client: SupabaseClient, selector: string) => Promise<{
    data: (SchedulePatient & { found?: boolean }) | null;
    error: { message: string } | null;
  }> = findSchedulePatient,
): Promise<SchedulePatient | null> {
  const value = (await cookies()).get(SCHEDULE_PATIENT_COOKIE)?.value;
  if (!value) return null;
  const { data } = await supabase.auth.getUser();
  if (!data.user) return null;
  const selection = openSelection(value, data.user.id, facility);
  if (!selection) return null;
  const current = await findPatient(supabase, selection.selector);
  if (current.error || !current.data?.found || current.data.patient_id !== selection.patientId) return null;
  return current.data;
}
