import type { SupabaseClient } from "@supabase/supabase-js";

/** Keep facility, justification and fresh password in the same audited database transaction. */
export async function requestEmergencyGrant(client: SupabaseClient, patientId: string, facilityId: string | undefined, reason: string, reasonCode: string, password: string) {
  if (!facilityId) return { error: "facility_not_available" };
  if (!password) return { error: "reauth_required" };
  const { data, error } = await client.rpc("api_break_glass_access", {
    p_patient_id: patientId, p_reason: reason, p_reason_code: reasonCode,
    p_organization_id: facilityId, p_stepup_password: password,
  });
  // A rejected password returns NULL so its verification-rate charge commits.
  if (!error && data === null) return { error: "reauth_required" };
  return { error: error?.message ?? (typeof data === "string" && data.length > 0 ? null : "request_failed") };
}
