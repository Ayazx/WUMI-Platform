import assert from "node:assert/strict";
import test from "node:test";
import {
  applyDeliveryReceipt,
  createChannelFixture,
  createOutboundFixture,
} from "./erp-channel-fixture.mjs";

const now = Date.parse("2027-01-05T04:00:00Z");
const offer = {
  tenantId: "clinic-a",
  patientId: "patient-a",
  contactVersion: 2,
  expiresAt: "2027-01-05T04:05:00Z",
  command: {
    requestId: "synthetic-id",
    dentistId: "dentist-a",
    chairId: "chair-a",
    assistantId: "assistant-a",
    start: "2027-01-05T06:00:00Z",
    end: "2027-01-05T06:30:00Z",
  },
};
const envelope = {
  offer,
  channel: "whatsapp",
  tenantId: "clinic-a",
  sender: "synthetic-sender",
  confirmed: true,
};

function makeBooking(overrides = {}) {
  const calls = [];
  const fixture = createChannelFixture({
    now: () => now,
    authorize: async ({ tenantId, patientId }) => ({
      allowed: true, tenantId, patientId, contactVersion: 2,
    }),
    book: async (command) => {
      calls.push(command);
      return { ok: true, appointmentId: "committed-appointment" };
    },
    listAlternatives: async () => [{ id: "different-time" }],
    ...overrides,
  });
  return { ...fixture, calls };
}

test("WhatsApp, chat and voice share a scoped operation and one committed receipt", async () => {
  const fixture = makeBooking();
  const responses = await Promise.all(["whatsapp", "chat", "voice"].map((channel) =>
    fixture.applyReply({ ...envelope, channel })));
  assert.deepEqual(fixture.calls, [{
    ...offer.command, tenantId: offer.tenantId, patientId: offer.patientId,
  }]);
  for (const response of responses) {
    assert.deepEqual(response, { kind: "booked", appointmentId: "committed-appointment" });
  }
});

test("a losing request asks the scheduling port for alternatives", async () => {
  let lookedUp = false;
  const fixture = makeBooking({
    book: async () => ({ ok: false, kind: "conflict" }),
    listAlternatives: async ({ scope, command }) => {
      lookedUp = true;
      assert.equal(scope.tenantId, envelope.tenantId);
      assert.deepEqual(command, offer.command);
      return [{ id: "different-time" }];
    },
  });
  assert.deepEqual(await fixture.applyReply(envelope), {
    kind: "choose_alternative", slots: [{ id: "different-time" }],
  });
  assert.equal(lookedUp, true);
});

test("unconfirmed, stale, mismatched tenant and stale-contact choices never book", async () => {
  const fixture = makeBooking();
  assert.deepEqual(await fixture.applyReply({ ...envelope, confirmed: false }), {
    kind: "confirmation_required",
  });
  assert.deepEqual(await fixture.applyReply({
    ...envelope, offer: { ...offer, expiresAt: new Date(now).toISOString() },
  }), { kind: "offer_invalid" });
  assert.deepEqual(await fixture.applyReply({
    ...envelope, offer: { ...offer, expiresAt: "invalid" },
  }), { kind: "offer_invalid" });
  assert.deepEqual(await fixture.applyReply({ ...envelope, tenantId: "clinic-b" }), {
    kind: "offer_invalid",
  });
  assert.deepEqual(await fixture.applyReply({
    ...envelope, offer: { ...offer, contactVersion: 1 },
  }), { kind: "staff_assistance" });
  assert.deepEqual(fixture.calls, []);
});

test("a denied or mismatched patient authority never books", async () => {
  for (const authorization of [
    null, { allowed: true, tenantId: "clinic-a", patientId: "patient-b", contactVersion: 2 },
  ]) {
    const fixture = makeBooking({ authorize: async () => authorization });
    assert.deepEqual(await fixture.applyReply(envelope), { kind: "staff_assistance" });
    assert.deepEqual(fixture.calls, []);
  }
});

test("timeout or a missing appointment ID requires reconciliation", async () => {
  for (const book of [
    async () => { throw new Error("operation timed out"); },
    async () => ({ ok: true }),
  ]) {
    const fixture = makeBooking({ book });
    assert.deepEqual(await fixture.applyReply(envelope), { kind: "reconcile_booking" });
  }
});

const intent = {
  intentId: "reminder-v3",
  tenantId: "clinic-a",
  wabaId: "waba-a",
  numberId: "number-a",
  contactVersion: 2,
  caseVersion: 3,
  template: "synthetic-reminder",
  opaqueRecipient: "test-recipient",
};
const current = { ...intent, enabled: true, optIn: true, templateApproved: true };

test("concurrent outbound attempts submit once with only provider fields", async () => {
  const fixture = createOutboundFixture({ readPolicy: async () => current });
  const payloads = [];
  const provider = {
    async send(payload) {
      payloads.push(payload);
      return { messageId: "synthetic-provider-id" };
    },
  };
  const results = await Promise.all([
    fixture.send(intent, provider), fixture.send(intent, provider),
  ]);
  assert.deepEqual(payloads, [{
    opaqueRecipient: "test-recipient", template: "synthetic-reminder", intentId: "reminder-v3",
  }]);
  assert.deepEqual(results, Array(2).fill({ kind: "accepted", messageId: "synthetic-provider-id" }));
});

test("outbound contact, opt-in, template and case versions are checked at send time", async () => {
  for (const changes of [
    { contactVersion: 3 }, { optIn: false }, { caseVersion: 4 }, { enabled: false },
    { templateApproved: false }, { wabaId: "waba-b" }, { numberId: "number-b" },
  ]) {
    const fixture = createOutboundFixture({ readPolicy: async () => ({ ...current, ...changes }) });
    const response = await fixture.send(intent, { send: () => assert.fail("Unexpected delivery") });
    assert.deepEqual(response, { kind: "suppressed" });
  }
});

test("ambiguous outbound acceptance is quarantined rather than resubmitted", async () => {
  const fixture = createOutboundFixture({ readPolicy: async () => current });
  let sent = 0;
  const provider = {
    async send() {
      sent += 1;
      throw new Error("provider response timed out");
    },
  };
  assert.deepEqual(await fixture.send(intent, provider), { kind: "reconcile_delivery" });
  assert.deepEqual(await fixture.send(intent, provider), { kind: "reconcile_delivery" });
  assert.equal(sent, 1);
});

test("receipt updates cannot regress status or cross tenant, number or message", () => {
  const delivery = { ...intent, messageId: "message-one", state: "sent" };
  const delivered = applyDeliveryReceipt(delivery, { ...delivery, state: "delivered" });
  assert.equal(delivered.state, "delivered");
  assert.equal(applyDeliveryReceipt(delivered, { ...delivery, state: "sent" }), delivered);
  assert.equal(applyDeliveryReceipt(delivered, { ...delivery, state: "delivered" }), delivered);
  for (const changes of [
    { tenantId: "clinic-b" }, { wabaId: "waba-b" }, { numberId: "number-b" },
    { messageId: "message-two" },
  ]) {
    assert.equal(applyDeliveryReceipt(delivered, { ...delivery, ...changes, state: "read" }), delivered);
  }
});
