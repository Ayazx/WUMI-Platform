"use server";

import { clinicalError, complete, posting, type ClinicalFeedback } from "../action-support";
import { readText, sbarFields } from "../workstation";

export async function sendHandover(_: ClinicalFeedback, form: FormData) {
  const context = await posting(form);
  if (!context) return clinicalError("not_authorized");
  const stay = readText(form, "stayId");
  const { error } = await context.supabase.rpc("api_create_shift_handover", {
    p_facility_id: context.facilityId, p_stay_id: stay, p_request_id: context.request,
    p_incoming_nurse_id: readText(form, "nurse"), p_shift_label: readText(form, "shift"),
    p_sbar: Object.fromEntries(sbarFields.map(([key]) => [key, readText(form, key)])),
    p_supersedes: readText(form, "supersedes") || null,
  });
  if (error) return clinicalError(error.message);
  complete("handover", "sent", stay);
}

export async function acknowledgeHandover(_: ClinicalFeedback, form: FormData) {
  const context = await posting(form);
  if (!context) return clinicalError("not_authorized");
  const stay = readText(form, "stayId");
  const status = readText(form, "status");
  if (form.get("verify") !== "on") return clinicalError("invalid_argument");
  const { error } = await context.supabase.rpc("api_acknowledge_shift_handover", {
    p_facility_id: context.facilityId, p_stay_id: stay, p_request_id: context.request,
    p_handover_id: readText(form, "handoverId"), p_status: status,
    p_dispute_reason: readText(form, "reason") || null,
  });
  if (error) return clinicalError(error.message);
  complete("handover", status, stay);
}
