"use server";

import { clinicalError, complete, posting, type ClinicalFeedback } from "../action-support";
import { readText, uuidPattern } from "../workstation";

export async function scheduleDose(_: ClinicalFeedback, form: FormData) {
  const context = await posting(form);
  if (!context) return clinicalError("not_authorized");
  const stay = readText(form, "stayId");
  const raw = readText(form, "scheduledFor");
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(raw)) return clinicalError("invalid_argument");
  const { error } = await context.supabase.rpc("api_schedule_inpatient_mar_slot", {
    p_facility_id: context.facilityId, p_stay_id: stay, p_request_id: context.request,
    p_order_id: readText(form, "order"), p_scheduled_for: `${raw}:00+05:00`,
  });
  if (error) return clinicalError(error.message);
  complete("mar", "scheduled", stay);
}

export async function cancelDose(_: ClinicalFeedback, form: FormData) {
  const context = await posting(form);
  if (!context) return clinicalError("not_authorized");
  const stay = readText(form, "stayId");
  const { error } = await context.supabase.rpc("api_cancel_inpatient_mar_slot", {
    p_facility_id: context.facilityId, p_stay_id: stay, p_request_id: context.request, p_slot_id: readText(form, "slotId"),
  });
  if (error) return clinicalError(error.message);
  complete("mar", "cancelled", stay);
}

export async function recordDose(_: ClinicalFeedback, form: FormData) {
  const context = await posting(form);
  if (!context) return clinicalError("not_authorized");
  const stay = readText(form, "stayId");
  const raw = readText(form, "dose");
  if (raw && (!/^\d+(?:\.\d+)?$/.test(raw) || raw.length > 28)) return clinicalError("invalid_argument");
  const { error } = await context.supabase.rpc("api_record_mar_administration", {
    p_facility_id: context.facilityId, p_stay_id: stay, p_request_id: context.request, p_slot_id: readText(form, "slotId"),
    p_outcome: readText(form, "outcome"), p_dose_given: raw || null, p_dose_unit: readText(form, "unit") || null,
    p_route_given: readText(form, "route") || null, p_reason: readText(form, "reason") || null,
    p_override_of: readText(form, "overrideOf") || null, p_patient_verified: form.get("patient") === "on",
    p_product_verified: form.get("product") === "on", p_dose_verified: form.get("checkDose") === "on",
    p_route_verified: form.get("checkRoute") === "on", p_time_verified: form.get("time") === "on",
  });
  if (error) return clinicalError(error.message);
  complete("mar", "recorded", stay);
}

export async function reconcileMedications(_: ClinicalFeedback, form: FormData) {
  const context = await posting(form);
  if (!context) return clinicalError("not_authorized");
  const stay = readText(form, "stayId");
  const decisions: Record<string, { action: string; rationale: string }> = {};
  for (const key of form.keys()) {
    if (!key.startsWith("decision-")) continue;
    const id = key.slice("decision-".length);
    if (!uuidPattern.test(id)) return clinicalError("invalid_argument");
    decisions[id] = { action: readText(form, key), rationale: readText(form, `rationale-${id}`) };
  }
  const { error } = await context.supabase.rpc("api_record_discharge_med_reconciliation", {
    p_facility_id: context.facilityId, p_stay_id: stay, p_request_id: context.request,
    p_decisions: decisions, p_reviewed: form.get("reviewed") === "on",
  });
  if (error) return clinicalError(error.message);
  complete("mar", "reconciled", stay);
}
