import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { hospitalContext, hospitalPaths, readText, uuidPattern } from "./workstation";

export const hospitalErrors: Record<string, string> = {
  not_authorized: "This hospital or your current permissions do not allow this action.",
  invalid_argument: "Review the required fields and submit again.",
  invalid_vitals: "Check the vital sign values and units.",
  conflict: "This record has changed. Review its current state before retrying.",
  idempotency_conflict: "This request was already used for different details. Review the current record.",
  rate_limited: "Too many requests. Wait briefly and try again.",
  facility_frozen: "Changes are paused at this facility. Follow its downtime procedure.",
  ed_identity_reconciliation_required: "Match this case to a verified patient before continuing.",
  ed_encounter_already_registered: "This emergency encounter is already linked to a triage case.",
  ed_invalid_disposition: "Review the current ED status before recording this disposition.",
  ed_disposition_requires_doctor: "Only a doctor can discharge a patient from the emergency department. Ask the treating doctor to record it.",
  ed_transfer_departure_required: "Record the confirmed transfer departure first.",
  ed_inpatient_admission_required: "Admit the patient from this emergency encounter before marking them admitted.",
  transfer_acceptance_required: "Enter both the accepting facility or service and its clinician.",
  transfer_fallback_required: "Document the fallback care plan when no service is available.",
  transfer_invalid_transition: "The transfer has changed. Review the current milestone.",
  inpatient_stay_closed: "This stay is closed and its clinical records are read-only.",
  mar_order_mismatch: "This dose does not belong to the selected inpatient order and stay.",
  mar_order_not_schedulable: "A structured, active inpatient order is needed to schedule this dose.",
  mar_slot_already_exists: "A dose is already scheduled for this order at that time.",
  mar_schedule_outside_stay: "Choose a dose time after the admission time and within the next 30 days.",
  mar_duplicate_administration: "A dose outcome already exists. Review the MAR before proceeding.",
  mar_override_not_authorized: "An authorized prescriber other than the original recorder is required to amend this outcome.",
  mar_reason_required: "Enter the reason for this dose outcome or amendment.",
  mar_five_rights_required: "Verify all five rights before recording a dose as administered.",
  mar_order_changed: "The medication order has changed. Confirm the current order with the prescriber.",
  mar_dose_route_mismatch: "The recorded dose, unit or route differs from the scheduled order.",
  mar_dose_not_due: "This dose is not yet due.",
  mar_safety_hold: "The order is on a medication safety hold. Contact the prescriber or pharmacy.",
  handover_distinct_nurses_required: "Choose a different nurse to receive and acknowledge this handover.",
  handover_recipient_unavailable: "The selected nurse is unavailable for handover at this hospital.",
  invalid_sbar: "Complete all SBAR fields, including open actions.",
  discharge_critical_labs_unresolved: "Record clinical follow-up for the outstanding critical lab results before signing.",
  reconciliation_review_required: "Confirm that you reviewed the medication history and discharge plan.",
  reconciliation_sealed_orders: "A sealed medication record requires authorized review before reconciliation.",
  reconciliation_complete_decisions_required: "Provide one decision and rationale for every listed medication order.",
};

export type ClinicalFeedback = { error: string } | null;
export type ClinicalAction = (previous: ClinicalFeedback, form: FormData) => Promise<ClinicalFeedback>;

export async function posting(form: FormData) {
  const { facility, supabase } = await hospitalContext();
  const request = readText(form, "requestId");
  if (!facility || !uuidPattern.test(request)) return null;
  return { supabase, facilityId: facility.id, request };
}

export function clinicalError(code: string): ClinicalFeedback {
  return { error: Object.hasOwn(hospitalErrors, code)
    ? hospitalErrors[code] : "The action could not be confirmed. Review the current record before trying again." };
}

export function complete(section: "ed" | "mar" | "handover", done: string, stay?: string): never {
  revalidatePath(hospitalPaths.home);
  revalidatePath(hospitalPaths[section]);
  const query = new URLSearchParams({ done });
  if (stay && uuidPattern.test(stay)) query.set("stay", stay);
  redirect(`${hospitalPaths[section]}?${query}`);
}

export function integerOrNull(raw: string) {
  if (!/^-?\d+$/.test(raw)) return null;
  const value = Number(raw);
  return Number.isSafeInteger(value) && value >= -2147483648 && value <= 2147483647 ? value : null;
}
