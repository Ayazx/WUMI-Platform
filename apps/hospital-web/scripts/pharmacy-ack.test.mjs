import { test } from "node:test";
import assert from "node:assert/strict";
import { buildAcknowledgements, contraindicatedFindings, gatingFindings, readDispenseDraft, readMedicationSafety, reasonOptions } from "../src/lib/pharmacy-ack.mjs";

const major = { finding_id: "aaa", tier: "major", kind: "interaction" };
const unresolved = { finding_id: "bbb", tier: "major", kind: "unresolved" };
const contraindicated = { finding_id: "ccc", tier: "contraindicated", kind: "interaction" };

test("reason vocabulary is per finding kind, matching Flutter", () => {
  assert.deepEqual(reasonOptions("unresolved"), [
    "product_identity_confirmed_pack", "product_confirmed_prescriber", "prescriber_reviewed",
  ]);
  assert.deepEqual(reasonOptions("interaction"), [
    "prescriber_reviewed", "acted_on_guidance", "benefit_outweighs_risk", "patient_counselled",
  ]);
});

test("valid per-finding ack is accepted", () => {
  const { ack, errors } = buildAcknowledgements(
    [["ack:aaa", "acted_on_guidance"], ["ack:bbb", "product_identity_confirmed_pack"]],
    [major, unresolved],
  );
  assert.deepEqual(errors, []);
  assert.equal(ack.length, 2);
});

test("arbitrary, wrong-kind, stale and duplicate acks are rejected", () => {
  const r1 = buildAcknowledgements([["ack:aaa", "invented_code"]], [major]);
  assert.ok(r1.errors.some((e) => e.startsWith("invalid_ack_code")));
  const r2 = buildAcknowledgements([["ack:aaa", "product_identity_confirmed_pack"]], [major]);
  assert.ok(r2.errors.some((e) => e.startsWith("invalid_ack_code")));
  const r3 = buildAcknowledgements([["ack:deadbeef", "prescriber_reviewed"]], [major]);
  assert.ok(r3.errors.some((e) => e.startsWith("stale_ack")));
  const r4 = buildAcknowledgements([["ack:aaa", "prescriber_reviewed"], ["ack:aaa", "patient_counselled"]], [major]);
  assert.ok(r4.errors.some((e) => e.startsWith("duplicate_ack")));
});

test("missing and blank major acks are rejected; contraindicated is excluded from overridable acks", () => {
  assert.ok(buildAcknowledgements([], [major]).errors.some((e) => e.startsWith("missing_ack")));
  assert.ok(buildAcknowledgements([["ack:aaa", "  "]], [major]).errors.some((e) => e.startsWith("blank_ack")));
  const onlyBlocked = buildAcknowledgements([], [contraindicated]);
  assert.deepEqual(onlyBlocked.errors, []);
  assert.deepEqual(onlyBlocked.ack, []);
  // Attempting to submit an ack for a contraindicated finding is rejected as stale/non-overridable.
  const attempted = buildAcknowledgements([["ack:ccc", "prescriber_reviewed"]], [contraindicated]);
  assert.ok(attempted.errors.some((e) => e.startsWith("stale_ack:ccc")));
  assert.deepEqual(gatingFindings([contraindicated, major]), [major]);
  assert.deepEqual(contraindicatedFindings([contraindicated, major]), [contraindicated]);
});

const clear = {
  all_clear: true, result_digest: "release-snapshot", findings: [],
  coverage: { record_access: "granted", allergy_access: "granted",
    excluded_vault: 0, excluded_hidden: 0, excluded_unknown_window: 0 },
  verification: { fully_resolved: true },
};

test("a resolved zero-finding result includes its digest and record coverage", () => {
  const clean = readMedicationSafety(clear);
  assert.deepEqual(clean.findings, []);
  assert.equal(clean.digest, "release-snapshot");
  assert.equal(clean.medicationsAvailable, true);
  const limited = readMedicationSafety({ ...clear, coverage: { ...clear.coverage, allergy_access: "denied", excluded_hidden: 1 } });
  assert.equal(limited.allergiesAvailable, false);
  assert.equal(limited.excludedRecords, 1);
});

test("incomplete, contradictory and ambiguous safety results fail closed", () => {
  const finding = { ...major, a: "Example product" };
  for (const payload of [null, {}, { findings: [] }, { ...clear, result_digest: null },
    { ...clear, findings: null }, { ...clear, coverage: {} }, { ...clear, verification: {} },
    { ...clear, all_clear: false }, { ...clear, verification: { fully_resolved: false }, all_clear: false },
    { ...clear, findings: [null] }, { ...clear, findings: [major] }, { ...clear, all_clear: false, findings: [finding, finding] },
    { ...clear, all_clear: false, findings: [{ ...finding, tier: "unknown" }] }]) {
    assert.equal(readMedicationSafety(payload), null);
  }
  const response = readMedicationSafety({ ...clear, all_clear: false, findings: [finding] });
  assert.deepEqual(response.major, [finding]);
  const moderate = { ...finding, tier: "moderate" };
  const advice = readMedicationSafety({ ...clear, all_clear: false, findings: [moderate] });
  assert.deepEqual(advice.moderate, [moderate]);
  assert.deepEqual(advice.major, []);
});

test("remaining balance and count units match the current fill", () => {
  const draft = { medication_request_id: "a", dispense_unit: null, dispense_quantity: 10, prescribed_unit: "mg",
    balance_this_fill: 6, dispenses: [{ status: "entered-in-error", quantity_unit: "capsule" }, { status: "completed", quantity_unit: "tablet" }] };
  assert.deepEqual(readDispenseDraft(draft, "a"), { balance: 6, unit: "tablet" });
  assert.deepEqual(readDispenseDraft({ ...draft, dispenses: [], balance_this_fill: null }, "a"), { balance: null, unit: null });
  assert.equal(readDispenseDraft(draft, "wrong"), null);
  assert.equal(readDispenseDraft({ ...draft, balance_this_fill: undefined }, "a"), null);
});
