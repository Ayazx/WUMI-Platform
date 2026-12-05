// Pharmacy interaction acknowledgement — pure server-side validation.
// Vocabulary and per-kind split mirrored from wumi-health/lib/features/pharmacist/widgets/
// interaction_safety_panel.dart::_reasonOptions (D6-44). The RPC only checks "non-blank";
// this module enforces the canonical coded vocabulary and one reason per gating finding.
export const REASON_CODES = Object.freeze({
  unresolved: ["product_identity_confirmed_pack", "product_confirmed_prescriber", "prescriber_reviewed"],
  other: ["prescriber_reviewed", "acted_on_guidance", "benefit_outweighs_risk", "patient_counselled"],
});

export function reasonOptions(kind) {
  return kind === "unresolved" ? REASON_CODES.unresolved : REASON_CODES.other;
}

export function contraindicatedFindings(findings) {
  return (Array.isArray(findings) ? findings : []).filter(
    (f) => f && f.tier === "contraindicated",
  );
}

/** Overridable gating findings (`major` only; `contraindicated` is a non-overridable hard-stop). */
export function gatingFindings(findings) {
  return (Array.isArray(findings) ? findings : []).filter(
    (f) => f && f.tier === "major",
  );
}

const clinicalTiers = new Set(["contraindicated", "major", "moderate", "minor"]);

/** Parse the RPC once for the queue and the dispense action. An unavailable result cannot authorize dispensing. */
export function readMedicationSafety(payload) {
  if (!payload || !Array.isArray(payload.findings)) return null;
  if (typeof payload.result_digest !== "string" || !payload.result_digest.trim()) return null;
  const coverage = payload.coverage;
  const accessStates = ["granted", "denied"];
  if (!accessStates.includes(coverage?.record_access) || !accessStates.includes(coverage?.allergy_access)) return null;
  const resolved = payload.verification?.fully_resolved;
  if (typeof resolved !== "boolean" || payload.all_clear !== (payload.findings.length === 0 && resolved)) return null;
  const exclusions = [coverage.excluded_vault, coverage.excluded_hidden, coverage.excluded_unknown_window];
  if (!exclusions.every((count) => Number.isSafeInteger(count) && count >= 0)) return null;
  const ids = new Set();
  for (const finding of payload.findings) {
    if (!finding || !clinicalTiers.has(finding.tier) ||
        typeof finding.finding_id !== "string" || !finding.finding_id.trim() || ids.has(finding.finding_id) ||
        typeof finding.kind !== "string" || !finding.kind.trim() || typeof finding.a !== "string" ||
        [finding.b, finding.reason, finding.action].some((v) => v != null && typeof v !== "string")) return null;
    ids.add(finding.finding_id);
  }
  if (!resolved && !payload.findings.some((f) => f.kind === "unresolved" && f.tier === "major")) return null;
  return {
    findings: payload.findings,
    major: gatingFindings(payload.findings),
    contraindicated: contraindicatedFindings(payload.findings),
    moderate: payload.findings.filter((finding) => finding.tier === "moderate"),
    digest: payload.result_digest,
    medicationsAvailable: coverage.record_access === "granted",
    allergiesAvailable: coverage.allergy_access === "granted",
    excludedRecords: exclusions.reduce((sum, count) => sum + count, 0),
  };
}

/**
 * @returns {{ack: Array<{finding_id:string,coded_reason:string}>, errors: string[]}}
 */
export function buildAcknowledgements(formEntries, findings) {
  const gating = gatingFindings(findings);
  const byId = new Map(gating.map((f) => [String(f.finding_id), f]));
  const seen = new Map();
  const errors = [];
  const ack = [];

  for (const [key, raw] of formEntries) {
    if (!key.startsWith("ack:")) continue;
    const findingId = key.slice(4);
    const coded = String(raw ?? "").trim();
    if (seen.has(findingId)) {
      errors.push(`duplicate_ack:${findingId}`);
      continue;
    }
    seen.set(findingId, coded);
    const finding = byId.get(findingId);
    if (!finding) {
      errors.push(`stale_ack:${findingId}`);
      continue;
    }
    if (!coded) {
      errors.push(`blank_ack:${findingId}`);
      continue;
    }
    if (!reasonOptions(finding.kind).includes(coded)) {
      errors.push(`invalid_ack_code:${findingId}:${coded}`);
      continue;
    }
    ack.push({ finding_id: findingId, coded_reason: coded });
  }

  for (const f of gating) {
    if (f.tier !== "major") continue;
    if (!seen.has(String(f.finding_id)) || !String(seen.get(String(f.finding_id))).trim()) {
      errors.push(`missing_ack:${f.finding_id}`);
    }
  }
  return { ack, errors };
}

/** Uses the count unit established by the prescription or an earlier completed handover. */
export function readDispenseDraft(payload, requestId) {
  if (!payload || payload.medication_request_id !== requestId || !Array.isArray(payload.dispenses)) return null;
  const balance = payload.balance_this_fill;
  if (balance !== null && (typeof balance !== "number" || !Number.isFinite(balance) || balance < 0)) return null;
  if (payload.dispense_unit != null && typeof payload.dispense_unit !== "string") return null;
  const firstFill = payload.dispenses.find((row) => row?.status === "completed" && typeof row.quantity_unit === "string" && row.quantity_unit.trim());
  return { balance, unit: payload.dispense_unit?.trim() || firstFill?.quantity_unit.trim() || null };
}
