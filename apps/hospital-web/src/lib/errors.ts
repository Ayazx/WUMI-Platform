/**
 * Refusal codes are API contract (API-03): the RPC raises P0001 with a stable
 * snake_case message and the UI must show a human sentence plus the code, never
 * the bare code and never a generic "error" (WF-09).
 */
const human: Record<string, string> = {
  not_authorized:
    "Your role cannot open patient records. Ask a clinician or an administrator to look this up.",
  not_authenticated: "Your session expired. Sign in again.",
  lookup_input_required: "Type a CNIC or scan a card first.",
  invalid_argument: "That value is not valid. Check it and try again.",
  insufficient_authority: "You do not have permission for this action.",
  not_found: "No matching record.",
  contraindicated_blocked:
    "Blocked by a safety check. A pharmacist must record a reason to proceed.",
  already_claimed: "Someone else has already taken this item. Refresh the list.",
  conflict: "The record changed while you were working. Reload and try again.",
  encounter_conflict:
    "A colleague saved this encounter while you were writing. Reload to see their note — your text has not been saved.",
  analyte_not_in_panel:
    "That analyte is not part of the panel that was ordered. Add the test as its own order instead.",
};

export function refusal(code: string | undefined | null): string {
  if (!code) return "Something went wrong. Try again.";
  const sentence = human[code];
  return sentence ? `${sentence} (${code})` : `Something went wrong (${code}).`;
}
