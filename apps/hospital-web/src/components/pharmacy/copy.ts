/** Refusal codes raised by the 0252 pharmacy lifecycle RPCs, as human sentences (WF-09). */
export const pharmacyRefusals: Record<string, string> = {
  not_authorized: "Your role at this facility cannot make this pharmacy change.",
  not_authenticated: "Your session expired. Sign in again.",
  facility_changed: "The selected facility changed. Review the new facility before continuing.",
  facility_frozen: "Writes are temporarily frozen at this facility. Contact an administrator.",
  rate_limited: "Too many changes in a short window. Wait briefly and retry.",
  invalid_argument: "Check the required fields and try again.",
  request_conflict: "This request was already used with different details. Reload the page and try again.",
  expired_stock: "Stock that is already expired cannot be received.",
  catalog_product_unverified: "That product is not in the current verified catalog for this market.",
  lot_not_found: "That lot is not recorded at this facility.",
  lot_not_available: "That lot is quarantined, depleted or otherwise unavailable for dispensing.",
  lot_expired: "That lot has expired and cannot be dispensed.",
  insufficient_stock: "That lot does not hold enough units. Review the current balance.",
  dispense_not_lot_tracked: "That dispense was not recorded against a stock lot, so it cannot be returned here.",
  return_exceeds_dispensed: "More units cannot be returned than were handed over.",
  owner_not_eligible: "Assign the work to a pharmacist who is currently on staff here.",
  prescription_not_actionable: "This prescription is no longer open.",
};

export const pharmacyConfirmations: Record<string, string> = {
  receive: "The stock receipt and its lot were recorded.",
  recall: "The lot was quarantined for recall.",
  return: "The return was recorded and the returned units were quarantined.",
  adjust: "The stock adjustment was recorded.",
  assign: "The prescription now has an accountable owner.",
};

export const returnReasons: Record<string, string> = {
  patient_declined: "Patient declined the medicine",
  prescription_changed: "Prescription changed",
  adverse_reaction: "Suspected adverse reaction",
  dispensing_error: "Dispensing error",
  recall: "Product recall",
  other: "Other documented reason",
};

export const lotStatusLabels: Record<string, string> = {
  available: "Available",
  quarantined_recall: "Recall quarantine",
  quarantined_return: "Return quarantine",
  expired: "Expired",
  depleted: "Depleted",
};

export const movementLabels: Record<string, string> = {
  receive: "Received",
  dispense: "Dispensed",
  partial_dispense: "Partial dispense",
  return: "Patient return",
  recall_quarantine: "Recall quarantine",
  adjustment: "Adjustment",
};

export function pharmacyRefusal(code: string | undefined): string | null {
  if (!code) return null;
  return Object.hasOwn(pharmacyRefusals, code)
    ? pharmacyRefusals[code]
    : "Wumi could not save this change. Review the inputs and try again.";
}

/** Only a known refusal code travels in the URL; anything else becomes a generic failure. */
export function pharmacyErrorCode(message: string | undefined): string {
  return message && Object.hasOwn(pharmacyRefusals, message) ? message : "write_failed";
}

export const fieldClass = "grid min-w-0 gap-1 text-sm font-medium text-ink-2";
export const controlClass =
  "w-full min-w-0 rounded-[var(--radius-sm)] border border-line-strong bg-sunken px-3 py-2 text-sm text-ink";
export const primaryButtonClass =
  "w-fit rounded-[var(--radius-sm)] bg-accent px-3 py-2 text-sm font-semibold text-accent-fg hover:bg-accent-hover";
export const outlineButtonClass =
  "w-fit rounded-[var(--radius-sm)] border border-line-strong bg-raised px-3 py-2 text-sm font-semibold text-ink hover:bg-hover";
