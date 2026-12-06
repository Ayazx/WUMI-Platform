"use server";

import { clinicalError, complete, integerOrNull, posting, type ClinicalFeedback } from "../action-support";
import { readText, vitalFields } from "../workstation";

export async function triage(_: ClinicalFeedback, form: FormData) {
  const context = await posting(form);
  if (!context) return clinicalError("not_authorized");
  const acuity = integerOrNull(readText(form, "acuity"));
  const vitals: Record<string, number> = {};
  for (const [key, , min, max] of vitalFields) {
    const raw = readText(form, key);
    if (!raw) continue;
    const val = Number(raw);
    if (!Number.isFinite(val) || val < min || val > max) return clinicalError("invalid_vitals");
    vitals[key] = val;
  }
  const caseId = readText(form, "caseId") || null;
  if (!caseId && form.get("verify") !== "on") return clinicalError("invalid_argument");
  const { error } = await context.supabase.rpc("api_ed_register_and_triage", {
    p_facility_id: context.facilityId, p_request_id: context.request, p_case_id: caseId,
    p_encounter_id: readText(form, "encounter") || null, p_temp_alias: readText(form, "alias") || null,
    p_acuity_level: acuity, p_chief_complaint: readText(form, "complaint"),
    p_vitals: vitals, p_version: integerOrNull(readText(form, "version")),
  });
  if (error) return clinicalError(error.message);
  complete("ed", caseId ? "reassessed" : "registered");
}

export async function reconcile(_: ClinicalFeedback, form: FormData) {
  const context = await posting(form);
  if (!context) return clinicalError("not_authorized");
  if (form.get("verify") !== "on") return clinicalError("invalid_argument");
  const { error } = await context.supabase.rpc("api_ed_reconcile_emergency_identity", {
    p_facility_id: context.facilityId, p_request_id: context.request,
    p_case_id: readText(form, "caseId"), p_encounter_id: readText(form, "encounter"),
    p_version: integerOrNull(readText(form, "version")),
  });
  if (error) return clinicalError(error.message);
  complete("ed", "reconciled");
}

export async function disposition(_: ClinicalFeedback, form: FormData) {
  const context = await posting(form);
  if (!context) return clinicalError("not_authorized");
  if (form.get("verify") !== "on") return clinicalError("invalid_argument");
  const { error } = await context.supabase.rpc("api_ed_set_disposition", {
    p_facility_id: context.facilityId, p_request_id: context.request, p_case_id: readText(form, "caseId"),
    p_disposition: readText(form, "disposition"), p_version: integerOrNull(readText(form, "version")),
  });
  if (error) return clinicalError(error.message);
  complete("ed", "disposition");
}

export async function escalation(_: ClinicalFeedback, form: FormData) {
  const context = await posting(form);
  if (!context) return clinicalError("not_authorized");
  const stayId = readText(form, "stayId") || null;
  const edId = readText(form, "caseId") || null;
  const status = readText(form, "status");
  const { error } = await context.supabase.rpc("api_record_inpatient_escalation", {
    p_facility_id: context.facilityId, p_request_id: context.request, p_ed_id: edId, p_stay_id: stayId,
    p_escalation_id: readText(form, "escalationId") || null, p_version: integerOrNull(readText(form, "version")),
    p_status: status, p_trigger: readText(form, "trigger") || null,
    p_score: integerOrNull(readText(form, "score")), p_concern: readText(form, "concern") || null,
    p_specialty: readText(form, "specialty") || null, p_accepting_facility: readText(form, "acceptingFacility") || null,
    p_accepting_clinician: readText(form, "acceptingClinician") || null, p_fallback: readText(form, "fallback") || null,
  });
  if (error) return clinicalError(error.message);
  complete(stayId ? "mar" : "ed", "escalation", stayId ?? undefined);
}
