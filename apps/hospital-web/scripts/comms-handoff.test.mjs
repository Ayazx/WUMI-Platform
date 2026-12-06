import test from "node:test";
import assert from "node:assert/strict";
import {
  validateChannelActivation,
  validateFollowUpTask,
  validateHandoffResolution,
} from "../src/lib/comms-handoff.ts";

test("channel activation fails closed when sender, template, or voice entitlement is missing", () => {
  assert.deepEqual(
    validateChannelActivation({
      channel: "whatsapp",
      senderVerified: false,
      consentTemplateApproved: true,
      callingApiEntitled: false,
      enabled: true,
    }),
    { allowed: false, reason: "sender_not_verified" },
  );

  assert.deepEqual(
    validateChannelActivation({
      channel: "voice",
      senderVerified: true,
      consentTemplateApproved: true,
      callingApiEntitled: false,
      enabled: true,
    }),
    { allowed: false, reason: "calling_api_not_entitled" },
  );

  assert.deepEqual(
    validateChannelActivation({
      channel: "whatsapp",
      senderVerified: true,
      consentTemplateApproved: true,
      callingApiEntitled: false,
      enabled: true,
    }),
    { allowed: true, reason: null },
  );
});

test("handoff resolution enforces valid action, positive version, and non-empty resolution note", () => {
  assert.equal(validateHandoffResolution("resolve", "ok", 1).valid, false);
  assert.equal(validateHandoffResolution("resolve", "Patient called back and booked", 0).valid, false);
  assert.equal(validateHandoffResolution("claim", "", 1).valid, true);
  assert.equal(validateHandoffResolution("resolve", "Patient called back and booked", 2).valid, true);
});

test("operational follow-up task validation rejects unsupported source types and bad timestamps", () => {
  assert.equal(
    validateFollowUpTask({ sourceType: "unknown", title: "Valid title", dueAt: "2026-12-10T10:00:00Z" }).valid,
    false,
  );
  assert.equal(
    validateFollowUpTask({ sourceType: "dental_recall", title: "Hi", dueAt: "2026-12-10T10:00:00Z" }).valid,
    false,
  );
  assert.equal(
    validateFollowUpTask({
      sourceType: "downtime_reconcile",
      title: "Reconcile offline intake sheet",
      dueAt: "2026-12-10T10:00:00Z",
    }).valid,
    true,
  );
});
