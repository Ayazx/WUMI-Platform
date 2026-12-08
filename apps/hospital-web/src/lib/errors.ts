/**
 * Refusal codes are API contract (API-03): the RPC raises P0001 with a stable
 * snake_case message and the UI must show a human sentence plus the code, never
 * the bare code and never a generic "error" (WF-09).
 */
const human: Record<string, string> = {
  request_failed: "The request could not be completed. Try again or contact your facility administrator.",
  network_unavailable: "The workstation cannot reach the server. Check your connection and try again.",
  patient_selection_expired: "Select the patient again before booking this appointment.",
  record_export_unavailable: "The record export could not be verified.",
  invalid_login: "The email or password was not accepted.",
  vault_locked: "Unlock your vault with your PIN first, then try again.",
  email_unconfirmed: "Verify your email address before signing in.",
  password_unchanged: "Choose a different password.",

  report_lookup_unavailable: "The report for this order could not be verified. Refresh this order before continuing.",
  report_data_unavailable: "The saved observations could not be verified. Reload the report.",
  report_changed: "This report has changed. Reload it and review the current results.",
  invalid_lab_value: "One or more results do not match the expected code or number. Review the values and save again.",
  lab_value_required: "Enter a result before saving the draft.",
  release_unconfirmed: "The release response could not be verified. Check the current report status before trying again.",
  not_authorized:
    "Your role does not allow this here. Ask a facility administrator if you need it.",
  not_authenticated: "Your session expired. Sign in again.",
  lookup_input_required: "Type a CNIC or scan a card first.",
  rate_limited:
    "Too many requests from this account in this window. Nothing further was read or written. Wait until the window ends, then try once more.",
  rate_limit_exceeded:
    "Too many requests from this account in this window. Nothing further was read or written. Wait until the window ends, then try once more.",
  invalid_argument: "That value is not valid. Check it and try again.",
  insufficient_authority: "You do not have permission for this action.",
  facility_not_available: "That facility is not available for your account.",
  facility_frozen: "Writes are temporarily frozen at this facility. Contact an administrator.",
  facility_writes_frozen: "Writes are temporarily frozen at this facility. Contact an administrator.",
  not_found: "No matching record.",
  patient_not_found: "No such patient record.",
  invoice_not_found: "No such invoice at this facility.",
  // Billing refusals returned as { reason } (Matrix D126: these all showed as request_failed).
  exceeds_outstanding: "That amount is more than the balance still owed. Enter the outstanding amount or less.",
  invoice_not_payable: "This invoice is not open for payment. Issue it first, or check whether it was paid or voided.",
  not_draft: "This invoice has already been issued, so its charges cannot change. Void it and issue a new one to correct it.",
  empty_invoice: "Add a charge before issuing this invoice.",
  has_payments: "This invoice has payments recorded against it, so it cannot be voided.",
  already_void: "This invoice was already voided.",
  service_not_found: "That service is not on this facility's price list. Refresh and choose again.",
  invalid_service_code: "Use 2 to 40 capital letters, digits or dashes for the code, for example CONSULT-OPD.",
  invalid_service_name: "Give the service a name of up to 120 characters.",
  service_code_taken: "Another service on this price list already uses that code.",
  order_not_found: "No such lab order at this facility.",
  contraindicated_blocked:
    "Blocked by a contraindicated drug interaction. This prescription cannot be dispensed here — contact the prescriber.",
  stock_not_on_record:
    "No stock of this medicine is on record here. Receive it under Stock, lots and recalls, or hold the prescription for stock.",
  prescribe_contraindicated:
    "Not sent: this medicine has a contraindicated interaction with a medicine already on the patient's record, which may come from another facility. Choose a different medicine.",
  already_claimed: "Someone else has already taken this item. Refresh the list.",
  already_accepted: "This item has already been accepted.",
  already_paid: "This invoice is already paid.",
  slot_taken:
    "Someone else just took that time. Pick one of the alternative times below, or choose another day.",
  not_bookable: "That time is no longer bookable. Choose an available time or another day.",
  booking_unconfirmed: "Booking could not be confirmed. Check your appointments or retry this same request.",
  booking_no_longer_current: "That booking has since changed. Review your appointments before booking again.",
  request_changed: "That request was used with different details. Reload the available times and start again.",
  appointment_change_unconfirmed: "The change could not be confirmed. Refresh the appointment before retrying.",
  appointment_context_changed: "The appointment is no longer available for this patient and facility. Refresh and check the selection.",
  appointment_not_found: "The appointment could not be found.",
  appointment_encounter_requires_review: "An existing visit is linked to this appointment. Ask the responsible clinician to review it before opening another.",
  arrival_identity_confirmation_required: "Verify two approved patient identifiers before checking in.",
  arrival_not_today: "Patients can be checked in only on the day of their appointment.",
  invalid_rooming_measurements: "Enter at least one measured value in the displayed units. A blood pressure requires both readings.",
  invalid_rooming_time: "Confirm that these measurements were taken for the selected patient at the recorded time.",
  not_arrivable: "This appointment is no longer in the required state. Refresh the waiting room.",
  not_cancellable: "This appointment can no longer be cancelled.",
  not_reschedulable: "This appointment can no longer be moved online. Ask the facility for help.",
  request_unchanged: "Choose a different time to move your appointment.",
  dental_calendar_required: "Ask the dental clinic to move this visit on its chair calendar.",
  not_noshowable: "This appointment can no longer be marked as a no-show.",
  conflict: "The record changed while you were working. Reload and try again.",
  idempotency_conflict:
    "This request key was already used with different details. Start a fresh submission.",
  invalid_request_id: "The request identifier is missing or invalid. Reload and try again.",
  encounter_conflict:
    "A colleague saved this encounter while you were writing. Reload to see their note — your text has not been saved.",
  analyte_not_in_panel:
    "That analyte is not part of the panel that was ordered. Add the test as its own order instead.",
  step_up_required:
    "That password was not accepted, so nothing was signed. Try again.",
  reauth_required:
    "This step needs your own account password. That one was not accepted, so nothing was written.",
  reason_required: "A reason is required for this action.",
  cannot_grant_unheld_permission: "You can only grant a permission you hold yourself at this facility. Ask Wumi support to grant this one.",
  cannot_deny_unheld_permission: "This person does not hold that permission, so there is nothing to remove.",
  consent_required: "Patient consent is required before accessing this record.",
  consent_revoked: "Patient consent has been revoked.",
  invalid_cnic: "Enter a valid 13-digit CNIC (for example 35202-1234567-1).",
  invalid_phone: "Enter a valid phone number.",
  cnic_matches_existing_record:
    "This CNIC is already on Wumi, perhaps from another clinic. Find the patient by this CNIC or their App ID on Find a patient instead of registering again.",
  // Pharmacy stock lots (Matrix D92)
  insufficient_stock: "That lot does not hold enough stock for this quantity. Choose another lot or dispense less.",
  lot_not_available: "That lot is quarantined or used up. Choose another lot.",
  lot_expired: "That lot has expired and cannot be dispensed. Choose another lot.",
  lot_not_found: "That lot is not in this pharmacy's stock. Refresh and choose again.",
  counseling_not_confirmed: "Confirm that you counselled the patient before handing the medicine over.",
  proxy_details_required: "Say how the person collecting is related to the patient.",
  formulation_unverifiable: "That lot is a different product from the one prescribed.",
  // Lab
  incomplete_lab_panel: "Complete all required measurements in the configured units before releasing this report.",
  empty_report: "A report with no results cannot be released. Enter at least one value.",
  report_not_for_order: "That report does not belong to this order.",
  invalid_unit: "That unit is not valid for this analyte.",
  unit_mismatch: "That unit does not match the analyte. Check the result's unit.",
  invalid_interpretation:
    "That abnormal flag is not one the database accepts (normal, low, high, or critical).",
  invalid_priority: "That priority is not one the lab queue accepts.",
  invalid_range: "A reference range needs both a low and a high, and low cannot exceed high.",
  not_a_lab_member: "You are not a member of a laboratory, so the lab desk is not open to you.",
  // Pharmacy
  medication_product_unavailable: "This product is unavailable or its verified catalog has changed. Search again before prescribing.",
  encounter_sign_author_only: "Only the clinician who started this visit can sign it.",
  inpatient_discharge_note_required:
    "Save a clinical note before signing. This visit is a hospital stay, and its bed cannot be released without a signed note.",
  interaction_review_required:
    "This medicine interacts seriously with one the patient takes. Review the interaction and tick that you reviewed it before sending.",
  medication_product_review_required: "Review the exact product and enter the dispense unit before sending.",
  pharmacy_market_mismatch: "This pharmacy is not approved in the prescription’s registered market. Select a verified pharmacy in that market.",
  pharmacy_clinical_hold_open: "A clinical safety hold is open. Resolve it through the pharmacy safety workflow.",
  medication_route_mismatch: "The route does not match the registered product. Review your selection.",
  medication_allergy_review_required: "The recorded allergy needs a documented clinical review before this prescription can be sent.",
  prescription_product_immutable: "The issued product and instructions cannot be edited. Use the authorized correction or replacement workflow.",
  dispense_unit_required: "Select the count or volume unit for this handover.",
  prescription_update_unconfirmed: "The prescription update could not be confirmed. Refresh the queue to check its current status.",
  dispense_unconfirmed: "The handover could not be confirmed. Check the prescription history before trying again.",
  prescription_expired: "This prescription has expired. The prescriber has to issue a new one.",
  prescription_not_dispensable:
    "This prescription cannot be dispensed in its current state — check whether it was already filled or cancelled.",
  no_refills_left: "No refills left. The prescriber has to authorise another one.",
  over_dispense: "That is more than the prescribed quantity.",
  unacknowledged_interaction:
    "Every safety finding needs a recorded reason before this can be dispensed.",
  safety_check_failed:
    "The interaction check could not run, so nothing was dispensed. Try again; if it keeps failing, a pharmacist has to review outside the system.",
  safety_findings_changed:
    "The safety findings changed while you were reviewing. Reload and review them again.",
  invalid_fulfillment_actor: "That kind of desk cannot fill this prescription.",
  not_a_pharmacy_member:
    "You are not a member of a pharmacy, so the pharmacy desk is not open to you.",
  no_valid_targets: "No desk at this facility can receive this item.",
  // Records and visits
  encounter_not_editable:
    "That visit is signed and closed. A change now needs an addendum, not an edit.",
  encounter_not_found: "No such visit on this record.",
  encounter_not_finalized:
    "This visit is not signed yet, so it is edited rather than amended. Nothing was added.",
  addendum_text_required: "Type the addendum before saving.",
  linked_encounter_locked_or_invalid:
    "The visit this belongs to is closed, so nothing can be added to it.",
  invalid_encounter_class: "That visit type is not one the facility offers (for example AMB or EMER).",
  invalid_visibility_scope: "That visibility scope is not one this record supports.",
  unknown_practitioner: "That practitioner is not registered at this facility.",
  // Requests and lists
  invalid_quantity: "Quantity has to be a number greater than zero.",
  invalid_arguments: "Some values were rejected. Check the fields and try again.",
  range_too_large: "That date range is too wide to load. Narrow it and try again.",
  too_many_ids: "Too many items were sent at once.",
  invalid_amount: "Enter a valid positive amount.",
  invalid_payment_method: "Select a supported payment method.",
  payment_exceeds_balance: "Payment amount exceeds the remaining invoice balance.",
  patient_already_merged: "This patient record has already been merged.",
  cannot_merge_same_patient: "Source and target patient records must be different.",
  invalid_facilities_response: "Could not read facility memberships. Try again.",
  // Organization onboarding & staff invites
  invite_not_found: "No matching staff invite was found for that code. Check the code and try again.",
  invite_expired: "This staff invite has expired. Ask your facility administrator to issue a new invite.",
  invite_email_mismatch:
    "This invite is restricted to a different email address. Sign in with the invited account or ask an administrator for a new invite.",
  application_not_pending: "This organization application has already been reviewed and is no longer pending.",
  organization_not_found: "No matching organization application was found.",
  invalid_decision: "Choose either approve or reject to review this application.",
  rejection_reason_required: "Provide a rejection reason before rejecting an organization application.",
  invalid_facility_type:
    "Select a valid facility type (clinic, dental, hospital, lab, or pharmacy).",
  invalid_role: "Select a valid staff role for this facility.",
  organization_not_verified: "Facilities can be added only to an approved organization.",
  mfa_required: "Confirm your sign-in with your authenticator app first, then try again.",
  ticket_ref_required: "Enter the support ticket this access is for.",
  invalid_ttl: "Support access can last from 1 to 240 minutes.",
  merge_outside_facility: "One of these App IDs is not managed by this facility. Only records this facility manages can be merged; a record at another organization stays with that organization.",
  permission_removed_by_support: "Wumi support removed this permission for this person. Ask Wumi support to restore it.",
  facility_name_taken: "This organization already has a facility with that name.",
  user_not_pending: "This staff account is no longer pending approval.",
  invalid_state_transition:
    "This referral has already been finalized and cannot be changed.",
  invalid_state:
    "This item can no longer be changed in its current state.",
  already_exists:
    "This link or record already exists.",
  already_requested:
    "A refill request for this medication is already waiting for review.",
  limit_exceeded:
    "The maximum number of active links has been reached. Remove an existing one before adding another.",
  verification_code_unavailable:
    "Could not allocate a unique verification code right now. Try again.",
  // wave13:T3 — solo-practice doctor & dentist onboarding (migration …000263)
  not_pending_practitioner:
    "This account cannot start a practitioner application. Use a new account made from the Join page.",
  specialty_required: "Add at least one PMDC-registered specialty.",
  specialty_not_bookable: "One of the specialties chosen is not on the list patients can book.",
  dental_specialty_required: "A dental practice needs a dental specialty.",
  medical_specialty_required: "A medical practice needs a medical specialty.",
  qualification_evidence_required:
    "Each specialty needs its qualification (degree, institution and year), and the PMDC certificate and degree must be uploaded.",
  invalid_registration_number: "Enter the PMDC registration number exactly as it appears on the certificate.",
  duplicate_open_request: "You already have an application under review.",
  invalid_document_kind: "That document type is not accepted here.",
  file_too_large: "Files must be 10 MB or smaller.",
  unsupported_mime: "Upload a PDF, JPEG, PNG or WebP file.",
  self_review_forbidden: "You cannot review your own application, or give both approvals on one application.",
  no_verified_specialty: "At least one specialty must be confirmed against the PMDC register.",
  illegal_verification_transition: "This application cannot move to that step from where it is now.",
  invalid_profile_field: "One of the profile fields is not valid. Check the highlighted values.",
  invalid_practice_field: "One of the practice details is not valid. Check the values and try again.",
  // end wave13:T3
  "Invalid login credentials": "Email or password is not valid.",
  // wave13:T1
  invalid_entry_answer: "Choose one of the answers to continue.",
  illegal_onboarding_transition: "That step is not available from where you are. Reload the page to see your next step.",
  invalid_onboarding_path: "Choose one of the two ways to set up your profile.",
  invalid_identifier: "Enter the 13 digits of your CNIC or B-form, for example 35202-1234567-1.",
  otp_expired: "That code has expired. Ask for a new one, or let reception verify you.",
  claim_assist_not_pending: "This record request is no longer waiting. Refresh the list.",
  // wave13:T5
  invalid_red_flag_code: "One of the warning signs was not recognised. Go back and choose again.",
  session_not_found: "We could not find that check. Start a new one.",
  session_closed: "This check is already finished. Start a new one to change your answers.",
  invalid_answer: "One of the answers was not recognised. Check your answers and try again.",
  too_many_questions: "Too many answers were sent. Start a new check.",
  appointment_not_yours: "That visit cannot be used. Choose one of your own upcoming visits.",
  prompt_not_published: "This part of Find care is not ready yet. Use the list of areas instead.",
  schema_invalid: "We could not use that answer. Your suggestion is based on the list of areas instead.",
  ai_budget_exceeded: "This part of Find care is busy. Use the list of areas instead, or try later.",
  // wave13:T8
  reauth_failed: "Your password was not accepted, so nothing was changed.",
  unknown_role: "That role does not exist. Choose a role from the list.",
  cannot_change_own_role: "You cannot change your own role. Ask another administrator.",
  cannot_end_own_membership: "You cannot end your own access. Ask another administrator.",
  cannot_grant_super_admin: "Only a platform administrator can grant platform administrator access.",
  unknown_flag: "That feature switch does not exist. Switches are added by a database migration, not here.",
};

// wave13:T6 — lab discovery and patient lab booking (…0266). Object.assign, not literal keys, so
// codes that several wave-13 tracks reuse (version_conflict, request_conflict) cannot collide.
Object.assign(human, {
  no_approved_analyzer_policy:
    "This test cannot be published yet. A lab director must approve an analyzer policy for it first.",
  invalid_offering_field: "One of the test details is missing or not valid. Check the name, specimen, price and order rule.",
  request_conflict: "This request was already used with different details. Reload the page and try again.",
  order_required: "This test needs a doctor's order. Book it from the tests your doctor ordered.",
  self_order_disabled: "This lab does not take online bookings for this test without a doctor's order yet.",
  home_collection_unavailable:
    "The lab does not collect samples at that address for these tests. Choose a lab visit or another lab.",
  address_required: "Enter the full address, city and a contact phone number for home collection.",
  slot_in_past: "That time has already passed. Choose a later time.",
  specimen_not_accessioned: "No sample has been accessioned for this order yet. Accession it under Specimens, then release the report.",
  slot_too_far: "Choose a time within the next 30 days.",
  order_not_bookable: "This order can no longer be booked at this lab. Check your lab tests or ask your doctor.",
  order_already_booked: "This order already has a booking. Open it from your lab tests.",
  test_not_offered: "This lab does not offer that test online. Choose another lab.",
  booking_not_cancellable: "This booking can no longer be cancelled. Contact the lab for help.",
  booking_not_pending: "This booking was already handled. Refresh the list.",
  booking_not_confirmed: "Confirm the booking before starting accession.",
  already_accessioned: "This booking was already accessioned. Open the specimen from the lab orders.",
});

/**
 * A dropped connection is not a refusal. Every read and write in this app goes through
 * the same client, so a dead network arrives here as a fetch error — and without this it
 * rendered as "Something went wrong (TypeError: fetch failed)", which reads like a
 * permission problem and sends people to the wrong person for help.
 */
const unreachable =
  /fetch failed|failed to fetch|network|ECONNREFUSED|ECONNRESET|ENOTFOUND|EAI_AGAIN|ETIMEDOUT|socket hang up/i;

export function isUnreachable(code: string | undefined | null): boolean {
  return !!code && unreachable.test(code);
}

/** Only public contract codes can leave the server in URLs, API envelopes, or messages. */
export function publicErrorCode(raw: string | undefined | null): string {
  if (!raw) return "request_failed";
  if (Object.hasOwn(human, raw)) return raw;
  if (isUnreachable(raw)) return "network_unavailable";
  if (/invalid login credentials/i.test(raw)) return "invalid_login";
  if (/email not confirmed/i.test(raw)) return "email_unconfirmed";
  if (/same password|different from the old password/i.test(raw)) return "password_unchanged";
  return "request_failed";
}

export function refusal(raw: string | undefined | null): string {
  const code = publicErrorCode(raw);
  return `${human[code]} (${code})`;
}

const HTTP_STATUS_BY_CODE: Record<string, number> = {
  request_failed: 500,
  network_unavailable: 503,
  not_authenticated: 401,
  step_up_required: 401,
  reauth_required: 401,
  not_authorized: 403,
  insufficient_authority: 403,
  not_a_lab_member: 403,
  not_a_pharmacy_member: 403,
  consent_required: 403,
  consent_revoked: 403,
  facility_not_available: 403,
  not_found: 404,
  patient_not_found: 404,
  encounter_not_found: 404,
  invoice_not_found: 404,
  order_not_found: 404,
  invite_not_found: 404,
  organization_not_found: 404,
  invite_email_mismatch: 403,
  conflict: 409,
  encounter_conflict: 409,
  already_claimed: 409,
  already_accepted: 409,
  already_paid: 409,
  slot_taken: 409,
  idempotency_conflict: 409,
  // wave13:T3
  not_pending_practitioner: 409,
  duplicate_open_request: 409,
  illegal_verification_transition: 409,
  self_review_forbidden: 403,
  file_too_large: 413,
  unsupported_mime: 415,
  // end wave13:T3
  cnic_matches_existing_record: 409,
  // wave13:T1
  invalid_entry_answer: 400,
  illegal_onboarding_transition: 409,
  invalid_onboarding_path: 400,
  invalid_identifier: 400,
  otp_expired: 410,
  claim_assist_not_pending: 409,
  safety_findings_changed: 409,
  patient_already_merged: 409,
  application_not_pending: 409,
  user_not_pending: 409,
  facility_frozen: 409,
  facility_writes_frozen: 409,
  contraindicated_blocked: 422,
  prescribe_contraindicated: 422,
  stock_not_on_record: 409,
  unacknowledged_interaction: 422,
  dispense_unit_required: 422,
  dispense_unconfirmed: 502,
  prescription_update_unconfirmed: 502,
  prescription_expired: 422,
  prescription_not_dispensable: 422,
  no_refills_left: 422,
  over_dispense: 422,
  encounter_not_editable: 422,
  encounter_not_finalized: 422,
  empty_report: 422,
  incomplete_lab_panel: 422,
  invite_expired: 422,
  invalid_state_transition: 409,
  invalid_state: 409,
  already_exists: 409,
  already_requested: 409,
  limit_exceeded: 422,
  verification_code_unavailable: 503,
  invalid_decision: 400,
  rejection_reason_required: 400,
  invalid_facility_type: 400,
  organization_not_verified: 409,
  mfa_required: 401,
  ticket_ref_required: 422,
  invalid_ttl: 422,
  permission_removed_by_support: 409,
  merge_outside_facility: 403,
  facility_name_taken: 409,
  invalid_role: 400,
  invalid_service_code: 400,
  invalid_service_name: 400,
  service_code_taken: 409,
  rate_limited: 429,
  rate_limit_exceeded: 429,
  safety_check_failed: 503,
  // wave13:T5
  invalid_red_flag_code: 400,
  session_not_found: 404,
  session_closed: 409,
  invalid_answer: 400,
  too_many_questions: 400,
  appointment_not_yours: 403,
  prompt_not_published: 503,
  schema_invalid: 502,
  ai_budget_exceeded: 429,
  // wave13:T8
  reauth_failed: 401,
  unknown_role: 400,
  cannot_change_own_role: 403,
  cannot_end_own_membership: 403,
  cannot_grant_super_admin: 403,
  unknown_flag: 404,
};

export function refusalHttpStatus(code: string | undefined | null): number {
  return HTTP_STATUS_BY_CODE[publicErrorCode(code)] ?? 400;
}

// Clinician booking hours (schedule/availability).
Object.assign(human, {
  invalid_window: "Open at least one day, and make each open day end after it starts.",
  invalid_slot_minutes: "Choose an appointment length between 5 and 240 minutes.",
});
Object.assign(HTTP_STATUS_BY_CODE, { invalid_window: 422, invalid_slot_minutes: 422 });
Object.assign(HTTP_STATUS_BY_CODE, { slot_in_past: 422, slot_too_far: 422, specimen_not_accessioned: 409 });

// wave13:T2 — health-history intake and reconciliation (migration 20261207000262).
Object.assign(human, {
  invalid_section: "That part of the health history does not exist. Go back to the list of sections.",
  invalid_section_payload: "One of the answers is not in the expected form. Check the highlighted answer and save again.",
  uncoded_entry_requires_description: "Pick an item from the list, or describe it in your own words.",
  invalid_status: "That choice is not available for this section.",
  invalid_mode: "This intake was opened in a different role. Reload the page and try again.",
  invalid_reconcile_table: "This entry cannot be reviewed here.",
  invalid_reconcile_action: "That review action is not available.",
  not_patient_reported: "This entry was already reviewed or was not reported by the patient. Refresh to see its current state.",
});
Object.assign(HTTP_STATUS_BY_CODE, {
  invalid_section: 400,
  invalid_section_payload: 422,
  uncoded_entry_requires_description: 422,
  invalid_status: 400,
  invalid_mode: 400,
  invalid_reconcile_table: 400,
  invalid_reconcile_action: 400,
  not_patient_reported: 409,
});
// end wave13:T2
// wave13:T4 — public care directory and listing moderation (contracts §3.4).
Object.assign(human, {
  listing_not_found: "This listing is not available. It may have been removed or not published yet.",
  slug_taken: "Another listing already uses that web address. Choose a different one.",
});
Object.assign(HTTP_STATUS_BY_CODE, {
  listing_not_found: 404,
  slug_taken: 409,
});

// wave13:shared — codes several wave-13 tracks raise (WAVE13-CONTRACTS v2 §6.1). One wording and one HTTP status each,
// set last so no track block can override another; statuses follow 01-DATABASE-AND-API-STANDARDS §6/§6.1.
Object.assign(human, {
  aal2_required: "Confirm your sign-in with your authenticator app first, then try again.",
  evidence_required: "Some required evidence is missing. Complete every evidence item on the form, then try again.",
  version_conflict: "Someone else saved a change first. Reload the page and make your change again.",
  prohibited_claim: "Remove words that PMDC rules do not allow in a public profile (for example \u201cbest\u201d, \u201cguaranteed\u201d or \u201cNo. 1\u201d).",
  profile_incomplete: "Some required details are missing. Fill them in, then send for review again.",
  practitioner_not_verified: "This doctor's PMDC registration is not verified right now, so the profile cannot be published or booked.",
  minimum_identity_required: "Some identity details are missing. Add the full name, date of birth, sex and the other required details first.",
  feature_disabled: "This part of Wumi is switched off right now.",
});
Object.assign(HTTP_STATUS_BY_CODE, {
  aal2_required: 401,
  evidence_required: 422,
  version_conflict: 409,
  prohibited_claim: 422,
  profile_incomplete: 422,
  practitioner_not_verified: 409,
  minimum_identity_required: 422,
  feature_disabled: 403,
});
// end wave13:shared
