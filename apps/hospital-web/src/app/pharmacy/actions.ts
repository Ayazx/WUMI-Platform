"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createServerSupabase } from "@/lib/supabase/server";

/** Claims a prescription for this pharmacy. */
export async function acceptPrescription(formData: FormData) {
  const supabase = await createServerSupabase();
  const { data: facilities } = await supabase.from("facilities").select("id").limit(1);

  const { error } = await supabase.rpc("api_accept_medication_request", {
    p_medication_request_id: String(formData.get("requestId") ?? ""),
    p_organization_id: (facilities?.[0]?.id as string) ?? null,
  });
  if (error) redirect(`/pharmacy?err=${encodeURIComponent(error.message)}`);

  revalidatePath("/pharmacy");
  redirect("/pharmacy?ok=accepted");
}

/** Dispenses the claimed prescription at its prescribed quantity. */
export async function dispensePrescription(formData: FormData) {
  const supabase = await createServerSupabase();
  const requestId = String(formData.get("requestId") ?? "");

  // The prescribed quantity lives in the draft; the form only overrides it.
  const { data: draft } = await supabase.rpc("api_get_dispense_draft", {
    p_medication_request_id: requestId,
  });
  const d = (draft ?? {}) as { dispense_quantity?: number; dispense_unit?: string | null };
  const quantity = Number(formData.get("quantity") ?? 0) || Number(d.dispense_quantity ?? 0) || null;

  // The unit must match the prescription exactly (the RPC rejects `unit_mismatch`),
  // and the draft only carries it when one was set at prescribing time.
  const { data: request } = await supabase
    .from("medication_requests")
    .select("dose_unit, dispense_unit")
    .eq("id", requestId)
    .maybeSingle();
  const row = (request ?? {}) as { dose_unit?: string | null; dispense_unit?: string | null };
  const unit =
    String(formData.get("quantityUnit") ?? "") || d.dispense_unit || row.dispense_unit || row.dose_unit || null;

  const { error } = await supabase.rpc("api_dispense_medication", {
    p_medication_request_id: requestId,
    p_quantity_value: quantity,
    p_quantity_unit: unit,
    p_idempotency_key: `${requestId}:${quantity ?? "draft"}`,
    // Dispensing is a controlled act: the RPC demands a fresh password, not just a session.
    p_stepup_password: String(formData.get("stepupPassword") ?? "") || null,
    // A blocked interaction can only proceed with a recorded clinical reason.
    // shortcut: the full interaction-ack payload the Flutter app builds (per-interaction
    // ids) is not reconstructed here, so a `contraindicated_blocked` prescription cannot
    // be dispensed from the workstation yet — port api_check_medication_safety's ack shape
    // before pharmacies work from this screen alone.
    p_interaction_override_note: String(formData.get("overrideNote") ?? "") || null,
    p_interaction_ack: formData.get("overrideNote")
      ? { acknowledged: true, note: String(formData.get("overrideNote")) }
      : null,
  });
  if (error) redirect(`/pharmacy?err=${encodeURIComponent(error.message)}`);

  revalidatePath("/pharmacy");
  redirect("/pharmacy?ok=dispensed");
}
