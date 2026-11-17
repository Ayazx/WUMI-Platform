"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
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
    // Empty means "no lock" (a brand-new encounter has no version yet).
    p_expected_updated_at: String(formData.get("expectedUpdatedAt") ?? "") || null,
  });
  if (error) redirect(`/patients/${patientId}?err=${encodeURIComponent(error.message)}`);

  revalidatePath(`/patients/${patientId}`);
  redirect(`/patients/${patientId}?ok=saved`);
}

/** Signs the encounter (clinician-authored, append-only). */
export async function finalizeEncounter(formData: FormData) {
  const { supabase } = await client();
  const patientId = String(formData.get("patientId") ?? "");
  const { error } = await supabase.rpc("api_finalize_encounter", {
    p_encounter_id: String(formData.get("encounterId") ?? ""),
  });
  if (error) redirect(`/patients/${patientId}?err=${encodeURIComponent(error.message)}`);

  revalidatePath(`/patients/${patientId}`);
  redirect(`/patients/${patientId}?ok=signed`);
}

/** Orders a lab test or procedure against the encounter. */
export async function createOrder(formData: FormData) {
  const { supabase } = await client();
  const patientId = String(formData.get("patientId") ?? "");
  const encounterId = String(formData.get("encounterId") ?? "");

  const { error } = await supabase.rpc("api_create_service_request", {
    p_encounter_id: encounterId,
    p_system: String(formData.get("system") ?? "http://loinc.org"),
    p_code: String(formData.get("code") ?? ""),
    p_display: String(formData.get("display") ?? ""),
    p_reason: String(formData.get("reason") ?? "") || null,
    p_priority: String(formData.get("priority") ?? "routine"),
  });
  if (error) redirect(`/patients/${patientId}?err=${encodeURIComponent(error.message)}`);

  revalidatePath(`/patients/${patientId}`);
  redirect(`/patients/${patientId}?ok=ordered`);
}

/** Writes a prescription. Allergy and interaction refusals surface as errors. */
export async function prescribe(formData: FormData) {
  const { supabase } = await client();
  const patientId = String(formData.get("patientId") ?? "");
  const [code, display] = String(formData.get("medication") ?? "").split("|");

  const { error } = await supabase.rpc("api_create_medication_request", {
    p_encounter_id: String(formData.get("encounterId") ?? ""),
    p_system: "urn:wumi:formulary",
    p_code: code,
    p_display: display,
    p_dose_quantity: Number(formData.get("doseQuantity") ?? 1),
    p_dose_unit: "tablet",
    p_route: "oral",
    p_frequency: String(formData.get("frequency") ?? "OD"),
    p_duration_days: Number(formData.get("durationDays") ?? 7),
    p_dispense_quantity: Number(formData.get("dispenseQuantity") ?? 1),
    p_refills_allowed: 0,
    p_instructions: String(formData.get("instructions") ?? ""),
    p_priority: "routine",
    p_allergy_override: formData.get("allergyOverride") === "on",
    p_allergy_override_reason:
      String(formData.get("allergyOverrideReason") ?? "") || null,
  });
  if (error) redirect(`/patients/${patientId}?err=${encodeURIComponent(error.message)}`);

  revalidatePath(`/patients/${patientId}`);
  redirect(`/patients/${patientId}?ok=prescribed`);
}

/**
 * Merges a duplicate record into this one (ADR-0012). The database owns every rule — permission,
 * reason, chains, claimed accounts — so this action only resolves the app id a human typed and
 * passes the refusal straight through.
 */
export async function mergeDuplicate(formData: FormData) {
  const { supabase } = await client();
  const survivorId = String(formData.get("patientId") ?? "");
  const appId = String(formData.get("duplicateAppId") ?? "").trim();
  const reason = String(formData.get("reason") ?? "").trim();

  const { data: found, error: findError } = await supabase.rpc("api_find_patient_for_merge", {
    p_app_id: appId,
  });
  if (findError) {
    redirect(`/patients/${survivorId}?err=${encodeURIComponent(findError.message)}`);
  }
  const duplicate = (found ?? {}) as { id?: string; merged_into?: string | null };
  if (!duplicate.id) {
    redirect(`/patients/${survivorId}?err=not_found`);
  }
  if (duplicate.merged_into) {
    redirect(`/patients/${survivorId}?err=patient_merged`);
  }

  const { error } = await supabase.rpc("api_merge_patient", {
    p_duplicate_id: duplicate.id,
    p_survivor_id: survivorId,
    p_reason: reason,
  });
  if (error) {
    redirect(`/patients/${survivorId}?err=${encodeURIComponent(error.message)}`);
  }

  revalidatePath(`/patients/${survivorId}`);
  redirect(`/patients/${survivorId}?ok=merged`);
}
