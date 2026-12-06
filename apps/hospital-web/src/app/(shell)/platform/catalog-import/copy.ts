/** Refusal and row-error codes for the 0257 catalog import RPCs, as human sentences (WF-09). */
export const catalogRefusals: Record<string, string> = {
  not_authenticated: "Your session expired. Sign in again.",
  not_authorized: "Only a platform super administrator can install or withdraw a medication catalog.",
  mfa_required: "Verify with your authenticator app (MFA) before changing the medication catalog.",
  rate_limited: "Too many catalog operations in this window. Wait and try again.",
  invalid_argument: "Check the country, the snapshot and the SHA-256 digest, then try again.",
  checksum_mismatch: "The SHA-256 digest of this file does not match the digest you verified. Nothing was sent.",
  snapshot_rejected: "The snapshot has errors. Fix the rows listed below and run the dry run again.",
  snapshot_invalid: "The database found errors in this snapshot. Run the dry run again to see them.",
  snapshot_changed: "The snapshot changed after its dry run. Run the dry run again before publishing.",
  dry_run_required: "Run a clean dry run of exactly this snapshot before publishing it.",
  synthetic_snapshot_refused: "This is a labelled test fixture. It can be dry-run for training but never published.",
  release_version_exists: "This source version was already installed for this country. Publish a newer version.",
  confirmation_required: "Confirm that you verified the snapshot against the authority's source.",
  reason_required: "State why the release is being withdrawn (10 to 600 characters).",
  not_found: "That release no longer exists. Reload the page.",
  request_failed: "The request could not be completed. Try again or contact platform support.",
};

export const rowErrorCopy: Record<string, string> = {
  snapshot_too_large: "The file is larger than this console accepts in one upload.",
  invalid_json: "The file is not valid JSON.",
  invalid_csv: "The CSV has an unterminated quoted field.",
  missing_column: "A required CSV column is missing.",
  snapshot_not_object: "The JSON snapshot must be one object with a products list.",
  unsupported_format: "The snapshot must declare its format as the Wumi catalog snapshot v1.",
  country_mismatch: "The snapshot is for a different country than the one selected.",
  authority_mismatch: "The authority does not match the country (Pakistan: DRAP, United States: FDA).",
  invalid_source_url: "The source URL must be the authority's https address.",
  invalid_source_version: "Give the source version or release label (1 to 150 characters).",
  invalid_valid_until: "Give a valid-until date and time.",
  snapshot_expired: "The snapshot's valid-until date has passed.",
  products_required: "The snapshot has no product rows.",
  too_many_products: "The snapshot has more product rows than one release accepts.",
  row_not_object: "This row is not a product record.",
  not_text: "This value must be text.",
  required: "This value is required.",
  too_long: "This value is too long.",
  duplicate_registration_id: "This registration number appears more than once.",
  unmapped_formulary_code: "This formulary code is not in the Wumi formulary.",
  unresolved_ingredients: "This formulary code maps to no ingredient, so safety checks could not run.",
};

export function catalogRefusal(raw: string | null | undefined): string {
  const code = raw && Object.hasOwn(catalogRefusals, raw) ? raw : "request_failed";
  return `${catalogRefusals[code]} (${code})`;
}

export const rowError = (code: string) => rowErrorCopy[code] ?? code;
