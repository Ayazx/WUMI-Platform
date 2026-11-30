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
