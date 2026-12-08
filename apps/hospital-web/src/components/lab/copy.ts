/** Refusal codes raised by the 0253 lab governance RPCs, as human sentences (WF-09). */
export const labRefusals: Record<string, string> = {
  booking_not_due: "A visit can be marked as missed only after its booked time.",
  not_authorized: "Your lab role cannot make this change, or the record is not held by this lab.",
  not_authenticated: "Your session expired. Sign in again.",
  reauth_required: "Your password was not accepted. Enter your current password to sign this change.",
  facility_changed: "The selected facility changed. Review the new facility before continuing.",
  facility_frozen: "Writes are temporarily frozen at this facility. Contact an administrator.",
  rate_limited: "Too many changes in a short window. Wait briefly and retry.",
  invalid_argument: "Check the required fields and try again.",
  request_conflict: "This request was already used with different details. Reload the page and try again.",
  unknown_analyte: "That analyte is not in the coded test catalog.",
  invalid_policy: "The limits are inconsistent. Critical limits must sit outside the reference interval.",
  approver_must_differ: "A different lab director must approve a policy you proposed.",
  policy_retired: "That policy was already retired.",
  duplicate_accession: "That barcode is already accessioned at this lab.",
  order_not_accessionable: "That order is not open at this lab.",
  recollect_lineage_invalid: "Only a rejected specimen awaiting recollection, from the same order, can be replaced, and only once.",
  specimen_transition_invalid: "That specimen can no longer change state.",
  report_not_amendable: "Only a released report can be amended or corrected.",
  observation_not_amendable: "One of the results does not belong to this released report.",
  amendment_changes_nothing: "The new value matches the current value. Change at least one result.",
  report_not_released: "Only a released report can be attested.",
  already_attested: "This report already carries an originating-lab attestation.",
  specimen_not_billable: "Only a completed specimen can be charged.",
  duplicate_accession_charge: "This accession was already charged.",
  charge_already_closed: "That charge was already rejected or reversed.",
};

export const labConfirmations: Record<string, string> = {
  propose: "The policy was proposed. A second lab director must approve it before it takes effect.",
  approve: "The policy was approved and supersedes any earlier policy for the same scope.",
  retire: "The policy was retired.",
  accession: "The specimen was accessioned.",
  reject: "The specimen was rejected and the ordering clinician was notified.",
  amend: "The signed amendment was recorded and the ordering clinician was notified.",
  attest: "The originating-lab attestation was recorded.",
  charge: "The accession charge was posted.",
  charge_status: "The charge status was updated.",
};

export const rejectionReasons: Record<string, string> = {
  hemolyzed: "Hemolyzed",
  clotted: "Clotted",
  insufficient_volume: "Insufficient volume",
  mislabelled: "Mislabelled",
  wrong_container: "Wrong container",
  transport_delay: "Transport delay",
  other: "Other documented reason",
};

export const ageGroups: Record<string, string> = {
  all: "All ages", neonate: "Neonate", pediatric: "Pediatric", adult: "Adult", geriatric: "Geriatric",
};
export const sexScopes: Record<string, string> = { all: "All", female: "Female", male: "Male" };

export const policyStates: Record<string, string> = {
  active: "Active", scheduled: "Scheduled", pending_approval: "Awaiting approval", retired: "Retired",
};

export const specimenStates: Record<string, string> = {
  accessioned: "Accessioned", rejected: "Rejected", recollect_requested: "Recollect requested", completed: "Completed",
};

export function labRefusal(code: string | undefined): string | null {
  if (!code) return null;
  return Object.hasOwn(labRefusals, code) ? labRefusals[code] : "Wumi could not save this change. Review the inputs and try again.";
}

/** Only a known refusal code travels in the URL; anything else becomes a generic failure. */
export function labErrorCode(message: string | undefined): string {
  return message && Object.hasOwn(labRefusals, message) ? message : "write_failed";
}

export { controlClass, fieldClass, outlineButtonClass, primaryButtonClass } from "@/components/pharmacy/copy";
