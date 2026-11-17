"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireActiveFacility } from "@/lib/facility-context";
import { createServerSupabase } from "@/lib/supabase/server";

/** Claims a prescription for this pharmacy. */
export async function acceptPrescription(formData: FormData) {
  const supabase = await createServerSupabase();
  const facility = await requireActiveFacility(supabase);

  const { error } = await supabase.rpc("api_accept_medication_request", {
    p_medication_request_id: String(formData.get("requestId") ?? ""),
    p_organization_id: facility.organization_id,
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
  const d = (draft ?? {}) as {
    dispense_quantity?: number;
    dispense_unit?: string | null;
    prescribed_unit?: string | null;
  };
  const quantity = Number(formData.get("quantity") ?? 0) || Number(d.dispense_quantity ?? 0) || null;

  // The unit must match the prescription exactly (the RPC rejects `unit_mismatch`). It comes from the
  // draft, never from a direct read of medication_requests: RLS grants a pharmacist no SELECT there,
  // so that read returned NULL and every dispense died on the unit gate.
  const unit =
    String(formData.get("quantityUnit") ?? "") || d.dispense_unit || d.prescribed_unit || null;

  // Every gating finding carries its own coded reason, keyed to the exact finding_id the server
  // recomputes under its lock. A reason recorded for finding A must never satisfy finding B (H8),
  // which is why this is a per-finding map and not one global "override" boolean.
  const ack: Array<{ finding_id: string; coded_reason: string }> = [];
  for (const [key, value] of formData.entries()) {
    if (!key.startsWith("ack:")) continue;
    const coded = String(value).trim();
    if (coded) ack.push({ finding_id: key.slice(4), coded_reason: coded });
  }

  const { error } = await supabase.rpc("api_dispense_medication", {
    p_medication_request_id: requestId,
    p_quantity_value: quantity,
    p_quantity_unit: unit,
    p_idempotency_key: `${requestId}:${quantity ?? "draft"}`,
    // Dispensing is a controlled act: the RPC demands a fresh password, not just a session.
    p_stepup_password: String(formData.get("stepupPassword") ?? "") || null,
    // The note is optional and never satisfies the gate on its own (D6-44).
    p_interaction_override_note: String(formData.get("overrideNote") ?? "") || null,
    p_interaction_ack: ack.length > 0 ? ack : null,
  });
  if (error) redirect(`/pharmacy?err=${encodeURIComponent(error.message)}`);

  revalidatePath("/pharmacy");
  redirect("/pharmacy?ok=dispensed");
}
