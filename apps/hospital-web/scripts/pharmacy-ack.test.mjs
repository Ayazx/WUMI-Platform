import { test } from "node:test";
import assert from "node:assert/strict";
import { buildAcknowledgements, contraindicatedFindings, gatingFindings, reasonOptions } from "../src/lib/pharmacy-ack.mjs";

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
