"use server";

import { revalidatePath } from "next/cache";
import { createServerSupabase } from "@/lib/supabase/server";

async function client() {
  const supabase = await createServerSupabase();
  const { data } = await supabase.from("facilities").select("id").limit(1);
  const organizationId = (data?.[0]?.id as string) ?? null;
  if (!organizationId) throw new Error("no facility in scope for this account");
  return { supabase, organizationId };
}

/** Saves (or creates, when encounterId is null) an ambulatory encounter. */
export async function saveEncounter(formData: FormData) {
  const { supabase, organizationId } = await client();
  const patientId = String(formData.get("patientId") ?? "");
  const encounterId = String(formData.get("encounterId") ?? "") || null;

  const { error } = await supabase.rpc("api_save_encounter", {
    p_patient_id: patientId,
    p_organization_id: organizationId,
    p_encounter_id: encounterId,
    p_class_code: "AMB",
    p_reason: String(formData.get("reason") ?? "") || null,
    p_note: String(formData.get("note") ?? "") || null,
    p_assessment: String(formData.get("assessment") ?? "") || null,
  });
  if (error) throw new Error(error.message);

  revalidatePath(`/patients/${patientId}`);
}

/** Signs the encounter (clinician-authored, append-only). */
export async function finalizeEncounter(formData: FormData) {
  const { supabase } = await client();
  const patientId = String(formData.get("patientId") ?? "");
  const { error } = await supabase.rpc("api_finalize_encounter", {
    p_encounter_id: String(formData.get("encounterId") ?? ""),
  });
  if (error) throw new Error(error.message);

  revalidatePath(`/patients/${patientId}`);
}
