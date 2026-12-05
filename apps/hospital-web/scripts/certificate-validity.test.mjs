import assert from "node:assert/strict";
import test from "node:test";
import { certificateToday, certificateVerificationOutcome } from "../src/lib/certificate-validity.ts";

const certificate = { found: true, valid: true, status: "issued", valid_from: "2026-12-07", valid_until: "2026-12-09", is_expired: false };
const outcome = (today, fields = {}) => certificateVerificationOutcome({ ...certificate, ...fields }, today);

test("a genuinely issued certificate becomes effective on its first Karachi calendar day", () => {
  const before = certificateToday(new Date("2026-12-06T18:59:59Z"));
  const start = certificateToday(new Date("2026-12-06T19:00:00Z"));
  assert.equal(before, "2026-12-06");
  assert.equal(start, "2026-12-07");
  assert.equal(outcome(before), "upcoming");
  assert.equal(outcome(start), "verified");
  assert.equal(outcome(before, { valid_until: null }), "upcoming");
});

test("the last day is inclusive and an open-ended certificate continues to be effective", () => {
  assert.equal(outcome("2026-12-09"), "verified");
  assert.equal(outcome("2026-12-10"), "expired");
  assert.equal(outcome("2026-12-10", { valid_until: null }), "verified");
});

test("refusals, revocations, expiry and malformed periods cannot produce an active certificate", () => {
  assert.equal(certificateVerificationOutcome({ found: false }, "2026-12-08"), "not_found");
  assert.equal(outcome("2026-12-06", { status: "revoked" }), "revoked");
  assert.equal(outcome("2026-12-07", { valid: false }), "unconfirmed");
  assert.equal(outcome("2026-12-07", { is_expired: true }), "expired");
  assert.equal(outcome("2026-12-07", { status: null }), "unconfirmed");
  for (const fields of [{ valid_from: "" }, { valid_from: "2026-11-31" }, { valid_until: "" }, { valid_until: "2026-12-06" }]) {
    assert.equal(outcome("2026-12-07", fields), "unconfirmed");
  }
});
