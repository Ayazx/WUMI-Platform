"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { RefillReviewResult } from "@/components/refill-requests-panel";
import { refusal, publicErrorCode } from "@/lib/errors";
import { requireActiveFacility, selectedFacility } from "@/lib/facility-context";
import { createServerSupabase } from "@/lib/supabase/server";
import { buildAcknowledgements, readDispenseDraft, readMedicationSafety } from "@/lib/pharmacy-ack.mjs";

/** Claims a prescription for this pharmacy. */
export async function acceptPrescription(formData: FormData) {
  const supabase = await createServerSupabase();
  const facility = await requireActiveFacility(supabase);

  const { data, error } = await supabase.rpc("api_accept_medication_request", {
    p_medication_request_id: String(formData.get("requestId") ?? ""),
    p_organization_id: facility.organization_id,
  });
  if (error) redirect(`/pharmacy?err=${encodeURIComponent(publicErrorCode(error.message))}`);
  const claim = data as { claimed?: boolean; reason?: string } | null;
  if (claim?.claimed !== true) {
    redirect(`/pharmacy?err=${encodeURIComponent(publicErrorCode(claim?.reason ?? "already_accepted"))}`);
  }

  revalidatePath("/pharmacy");
  redirect("/pharmacy?ok=accepted");
}

/** Dispenses the claimed prescription at its prescribed quantity. */
export async function dispensePrescription(formData: FormData) {
  const supabase = await createServerSupabase();
  const requestId = String(formData.get("requestId") ?? "");

  // The prescribed quantity lives in the draft; the form only overrides it.
  const { data: draft, error: draftError } = await supabase.rpc("api_get_dispense_draft", {
    p_medication_request_id: requestId,
  });
  const defaults = readDispenseDraft(draft, requestId);
  if (draftError || !defaults) redirect(`/pharmacy?err=${encodeURIComponent(draftError?.message ? publicErrorCode(draftError?.message) : "prescription_not_dispensable")}`);
  const explicitQuantity = String(formData.get("quantity") ?? "").trim();
  const quantity = explicitQuantity ? Number(explicitQuantity) : defaults.balance;
  if (quantity == null || !Number.isFinite(quantity) || quantity <= 0) redirect("/pharmacy?err=invalid_quantity");
  const unit = String(formData.get("quantityUnit") ?? "").trim() || defaults.unit;
  if (!unit) redirect("/pharmacy?err=dispense_unit_required");

  // Re-run the safety check here, server-side. The browser's finding list is advisory: a crafted
  // form could carry a stale id, a reason for the wrong finding kind, or an arbitrary code. The RPC
  // re-checks under its lock; this validation stops those cases before the write and keeps the
  // workstation vocabulary identical to the Flutter pharmacist screen (D6-44).
  const { data: checked, error: checkError } = await supabase.rpc(
    "api_check_medication_safety",
    { p_medication_request_id: requestId },
  );
  if (checkError) redirect(`/pharmacy?err=${encodeURIComponent(publicErrorCode(checkError.message))}`);
  const safety = readMedicationSafety(checked);
  if (!safety) redirect("/pharmacy?err=safety_check_failed");
  if (safety.contraindicated.length > 0) {
    redirect("/pharmacy?err=contraindicated_blocked");
  }
  const { ack, errors } = buildAcknowledgements([...formData.entries()], safety.findings);
  if (errors.length) redirect("/pharmacy?err=unacknowledged_interaction");

  const expectedResultDigest =
    String(formData.get("expectedResultDigest") ?? "").trim() || null;
  if (expectedResultDigest !== safety.digest) redirect("/pharmacy?err=safety_findings_changed");
  const idempotencyKey =
    String(formData.get("idempotencyKey") ?? "").trim() || crypto.randomUUID();

  const lotId = String(formData.get("lotId") ?? "").trim();
  if (lotId) {
    // Stock on record: dispense through the lot ledger so the balance falls and a recall can
    // trace the recipient (Matrix D92). The RPC keeps step-up, the safety gate and fill accounting.
    const facility = await requireActiveFacility(supabase);
    const handover = formData.get("handoverRecipient") === "proxy" ? "proxy" : "patient";
    const { data: lotResult, error: lotError } = await supabase.rpc("api_dispense_from_lot", {
      p_facility_id: facility.organization_id,
      p_medication_request_id: requestId,
      p_lot_id: lotId,
      p_quantity: quantity,
      p_quantity_unit: unit,
      p_counseling_confirmed: formData.get("counselingConfirmed") === "yes",
      p_handover_recipient_type: handover,
      p_proxy_relationship: handover === "proxy" ? String(formData.get("proxyRelationship") ?? "").trim() || null : null,
      p_request_id: idempotencyKey,
      p_stepup_password: String(formData.get("stepupPassword") ?? "") || null,
      p_interaction_ack: ack.length > 0 ? ack : null,
      p_interaction_override_note: String(formData.get("overrideNote") ?? "") || null,
      p_expected_result_digest: expectedResultDigest,
    });
    if (lotError) redirect(`/pharmacy?err=${encodeURIComponent(publicErrorCode(lotError.message))}`);
    if (lotResult?.ok !== true) redirect("/pharmacy?err=dispense_unconfirmed");
    revalidatePath("/pharmacy");
    redirect("/pharmacy?ok=dispensed");
  }

  // FB-D32: a pharmacy that keeps lots dispenses through a lot, so the balance falls and a recall can
  // trace the patient. shortcut: checked here, not in api_dispense_medication (api_dispense_from_lot calls
  // it); move it into SQL with a transaction flag if pharmacists ever call the RPC directly.
  const stockFacility = await requireActiveFacility(supabase);
  const { data: inventory } = await supabase.rpc("api_get_pharmacy_inventory", { p_facility_id: stockFacility.organization_id });
  if (Array.isArray((inventory as { lots?: unknown[] } | null)?.lots) && (inventory as { lots: unknown[] }).lots.length > 0) {
    redirect("/pharmacy?err=stock_not_on_record");
  }

  const { data: result, error } = await supabase.rpc("api_dispense_medication", {
    p_medication_request_id: requestId,
    p_quantity_value: quantity,
    p_quantity_unit: unit,
    p_idempotency_key: idempotencyKey,
    // Dispensing is a controlled act: the RPC demands a fresh password, not just a session.
    p_stepup_password: String(formData.get("stepupPassword") ?? "") || null,
    // The note is optional and never satisfies the gate on its own (D6-44).
    p_interaction_override_note: String(formData.get("overrideNote") ?? "") || null,
    p_interaction_ack: ack.length > 0 ? ack : null,
    p_expected_result_digest: expectedResultDigest,
  });
  if (error) redirect(`/pharmacy?err=${encodeURIComponent(publicErrorCode(error.message))}`);

  if (result?.dispensed !== true || result.medication_request_id !== requestId) {
    redirect("/pharmacy?err=dispense_unconfirmed");
  }

  revalidatePath("/pharmacy");
  redirect("/pharmacy?ok=dispensed");
}

/** Pauses or resumes a claimed prescription without clearing clinical safety holds. */
export async function manageOperationalHold(formData: FormData) {
  const supabase = await createServerSupabase();
  const facility = await requireActiveFacility(supabase);
  const requestId = String(formData.get("requestId") ?? "").trim();
  const action = formData.get("holdAction");
  const reason = String(formData.get("reason") ?? "").trim();
  if ((action !== "hold" && action !== "resume") || reason.length < 5 || reason.length > 600) {
    redirect("/pharmacy?err=reason_required");
  }
  const { data, error } = await supabase.rpc("api_manage_pharmacy_operational_hold", {
    p_medication_request_id: requestId,
    p_organization_id: facility.organization_id,
    p_action: action,
    p_reason: reason,
  });
  if (error) redirect(`/pharmacy?err=${encodeURIComponent(publicErrorCode(error.message))}`);

  const expectedStatus = action === "hold" ? "on-hold" : "active";
  if (data?.id !== requestId || data.status !== expectedStatus) {
    redirect("/pharmacy?err=prescription_update_unconfirmed");
  }
  revalidatePath("/pharmacy");
  redirect(action === "hold" ? "/pharmacy?ok=held" : "/pharmacy?ok=resumed");
}

/** Declines a claimed prescription with a required reason (min 10 chars). */
export async function declinePrescription(formData: FormData) {
  const supabase = await createServerSupabase();
  const requestId = String(formData.get("requestId") ?? "").trim();
  const reason = String(formData.get("reason") ?? "").trim();
  if (reason.length < 10) {
    redirect("/pharmacy?err=reason_required");
  }

  const { data, error } = await supabase.rpc("api_decline_medication_request", {
    p_medication_request_id: requestId,
    p_reason: reason,
  });
  if (error) redirect(`/pharmacy?err=${encodeURIComponent(publicErrorCode(error.message))}`);

  if (data?.id !== requestId || data.status !== "cancelled") redirect("/pharmacy?err=prescription_update_unconfirmed");
  revalidatePath("/pharmacy");
  redirect("/pharmacy?ok=declined");
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Approves (+1 refill allowed) or declines a patient prescription refill request. */
export async function reviewPrescriptionRefill(
  _prevState: RefillReviewResult | null,
  formData: FormData,
): Promise<RefillReviewResult> {
  const supabase = await createServerSupabase();
  const facility = await selectedFacility(supabase);
  if (!facility?.organization_id) {
    return { ok: false, error: refusal("facility_not_available") };
  }

  const refillRequestId = String(formData.get("refillRequestId") ?? "").trim();
  const decision = String(formData.get("decision") ?? "").trim();
  const decisionNote = String(formData.get("decisionNote") ?? "").trim();

  if (!UUID_RE.test(refillRequestId)) {
    return { ok: false, error: refusal("invalid_argument") };
  }
  if (decision !== "approved" && decision !== "declined") {
    return { ok: false, error: refusal("invalid_argument") };
  }
  if (decisionNote.length > 500 || (decision === "declined" && decisionNote.length < 5)) {
    return { ok: false, error: refusal("invalid_argument") };
  }

  const { data, error } = await supabase.rpc("api_review_prescription_refill", {
    p_refill_request_id: refillRequestId,
    p_facility_id: facility.organization_id,
    p_decision: decision,
    p_decision_note: decisionNote.length > 0 ? decisionNote : null,
  });

  if (error) {
    return { ok: false, error: refusal(error.message) };
  }

  const patientId =
    data &&
    typeof data === "object" &&
    typeof (data as { patient_id?: unknown }).patient_id === "string"
      ? (data as { patient_id: string }).patient_id
      : null;

  revalidatePath("/pharmacy");
  if (patientId) revalidatePath(`/patients/${patientId}`);
  revalidatePath("/patient/medications");
  revalidatePath("/patient");

  return {
    ok: true,
    message:
      decision === "approved"
        ? "Refill approved (+1 refill allowed)."
        : "Refill request declined.",
  };
}
