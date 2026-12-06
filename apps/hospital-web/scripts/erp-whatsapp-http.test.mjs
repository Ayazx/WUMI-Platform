import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import test from "node:test";
import { createWhatsAppHandlers, readWhatsAppSettings } from "../src/lib/whatsapp/adapter.ts";

const config = {
  accountId: "200000000001", numberId: "200000000002", graphVersion: "v26.0",
  template: "appointment_reminder_test", language: "en", accessToken: "fake-access-token",
  appSecret: "fake-app-secret".repeat(3), webhookToken: "fake-webhook-token".repeat(3),
  workerToken: "fake-worker-token".repeat(3),
};
const id = "c2290000-0000-0000-0000-000000000001";
const url = "http://test.invalid/api/integrations/whatsapp";
const recipient = "12025550112";
const providerId = "wamid.synthetic-provider";

function inbound(value, options = {}) {
  const entry = { id: options.account ?? config.accountId, changes: [{
    field: "messages", value: { ...value, metadata: { phone_number_id: options.number ?? config.numberId } },
  }] };
  const json = JSON.stringify({ object: "whatsapp_business_account", entry: [entry] });
  return new Request(url, {
    method: "POST", body: json,
    headers: { "x-hub-signature-256": "sha256=" + createHmac("sha256", options.secret ?? config.appSecret).update(json).digest("hex") },
  });
}

function worker(token = config.workerToken) {
  return new Request(`${url}/dispatch`, { method: "POST", headers: { authorization: `Bearer ${token}` } });
}

test("disabled or incomplete configuration does not expose a channel", () => {
  assert.equal(readWhatsAppSettings({}), null);
  assert.equal(readWhatsAppSettings({ WUMI_DENTAL_WHATSAPP_ENABLED: "1" }), null);
});

test("Meta verification challenge requires the configured verification token", async () => {
  const handlers = createWhatsAppHandlers(config, () => assert.fail("No RPC for challenge"));
  const params = new URLSearchParams({ "hub.mode": "subscribe", "hub.verify_token": config.webhookToken, "hub.challenge": "01992" });
  const accepted = handlers.challenge(new Request(`${url}?${params}`));
  assert.equal(accepted.status, 200);
  assert.equal(await accepted.text(), "01992");
  params.set("hub.verify_token", "mismatch");
  assert.equal(handlers.challenge(new Request(`${url}?${params}`)).status, 403);
});

test("a valid WhatsApp status carries only provider and correlation identifiers", async () => {
  const calls = [];
  const handlers = createWhatsAppHandlers(config, async (...args) => calls.push(args));
  const items = { statuses: [{ id: providerId, status: "delivered", biz_opaque_callback_data: id, recipient_id: recipient }] };
  assert.equal((await handlers.receive(inbound(items))).status, 200);
  assert.deepEqual(calls, [["worker_record_dental_whatsapp", {
    p_account_id: config.accountId, p_number_id: config.numberId, p_intent_id: id,
    p_provider_id: providerId, p_state: "delivered",
  }]]);
});

test("bad signature, mismatched account or number, and oversized input never reach the database", async () => {
  const handlers = createWhatsAppHandlers(config, () => assert.fail("Event must stop at edge"));
  const items = { statuses: [{ id: providerId, status: "delivered", biz_opaque_callback_data: id }] };
  assert.equal((await handlers.receive(inbound(items, { secret: "wrong secret" }))).status, 403);
  assert.equal((await handlers.receive(inbound(items, { account: "unexpected" }))).status, 200);
  assert.equal((await handlers.receive(inbound(items, { number: "unexpected" }))).status, 200);
  assert.equal((await handlers.receive(new Request(url, { method: "POST", body: "X".repeat(128 * 1024 + 1) }))).status, 413);
});

test("callback buttons require a message context and free text is discarded except STOP", async () => {
  const calls = [];
  const handlers = createWhatsAppHandlers(config, async (...args) => calls.push(args));
  assert.equal((await handlers.receive(inbound({ messages: [
    { id: "callback-event", type: "button", from: recipient, button: { payload: "wumi_callback" } },
    { id: "callback-event", type: "button", from: recipient, button: { payload: "wumi_callback" }, context: { id: providerId } },
    { id: "text-event", type: "text", from: recipient, text: { body: "This must never be stored." } },
    { id: "text-event", type: "text", from: recipient, text: { body: "  stop  " } },
  ] }))).status, 200);
  assert.deepEqual(calls, [
    ["worker_dental_whatsapp_reply", {
      p_account_id: config.accountId, p_number_id: config.numberId, p_event_id: "callback-event", p_provider_id: providerId,
      p_sender: recipient, p_intent: "callback",
    }],
    ["worker_dental_whatsapp_reply", {
      p_account_id: config.accountId, p_number_id: config.numberId, p_event_id: "text-event", p_provider_id: null,
      p_sender: recipient, p_intent: "stop",
    }],
  ]);
});

test("provider send uses a pinned Graph endpoint and a neutral template", async () => {
  const database = [];
  let submit;
  const handlers = createWhatsAppHandlers(config, async (method, data) => {
    database.push([method, data]);
    return method === "worker_claim_dental_whatsapp" ? { intent_id: id, recipient } : true;
  }, async (endpoint, options) => {
    assert.equal(endpoint, `https://graph.facebook.com/v26.0/${config.numberId}/messages`);
    assert.equal(options.headers.authorization, `Bearer ${config.accessToken}`);
    assert.equal(options.redirect, "error");
    submit = JSON.parse(options.body);
    return Response.json({ messages: [{ id: providerId }] });
  });
  assert.equal((await handlers.dispatch(worker("wrong"))).status, 403);
  assert.equal((await handlers.dispatch(worker())).status, 202);
  assert.deepEqual(submit, {
    messaging_product: "whatsapp", type: "template", to: recipient, biz_opaque_callback_data: id,
    template: {
      name: config.template, language: { code: config.language },
      components: [{
        type: "button", sub_type: "quick_reply", index: "0",
        parameters: [{ type: "payload", payload: "wumi_callback" }],
      }],
    },
  });
  assert.deepEqual(database, [
    ["worker_claim_dental_whatsapp", { p_account_id: config.accountId, p_number_id: config.numberId }],
    ["worker_record_dental_whatsapp", {
      p_account_id: config.accountId, p_number_id: config.numberId, p_intent_id: id, p_provider_id: providerId, p_state: "accepted",
    }],
  ]);
});

test("ambiguous Graph responses persist unknown without repeating submission", async () => {
  let attempts = 0;
  const handlers = createWhatsAppHandlers(config, async (method, args) => {
    if (method === "worker_claim_dental_whatsapp") return { intent_id: id, recipient };
    assert.equal(args.p_state, "unknown");
    assert.equal(args.p_provider_id, null);
    return true;
  }, async () => {
    attempts += 1;
    throw new Error("provider timeout");
  });
  assert.equal((await handlers.dispatch(worker())).status, 202);
  assert.equal(attempts, 1);
});

test("a signed event is eligible for provider retry when the database is unavailable", async () => {
  const handlers = createWhatsAppHandlers(config, async () => { throw new Error("fixture unavailable"); });
  assert.equal((await handlers.receive(inbound({
    statuses: [{ id: providerId, status: "sent" }],
  }))).status, 503);
});

test("a patient BOOK message returns only a sign-in link for the connected facility", async () => {
  const calls = [];
  const sends = [];
  const accepted = new Set();
  const handlers = createWhatsAppHandlers({ ...config, portalOrigin: "https://app.example.test" }, async (method, args) => {
    calls.push([method,args]);
    if (accepted.has(args.p_event_id)) return null;
    accepted.add(args.p_event_id);
    return id;
  }, async (endpoint, options) => {
    sends.push([endpoint, JSON.parse(options.body)]);
    return new Response(null, { status: 202 });
  });
  const message = { id: "synthetic-book", type: "text", from: recipient, timestamp: String(Math.floor(Date.now()/1000)), text: { body: " book " } };
  assert.equal((await handlers.receive(inbound({ messages: [message,message] }))).status, 200);
  assert.equal(sends.length,1);
  assert.match(sends[0][0], /graph\.facebook\.com/);
  const [method, args] = calls[0];
  assert.equal(method, "worker_claim_whatsapp_portal_reply");
  assert.deepEqual(Object.keys(args).sort(), ["p_account_id","p_event_id","p_number_id","p_sender_key"]);
  assert.match(args.p_sender_key, /^[0-9a-f]{64}$/);
  assert.match(sends[0][1].text.body, new RegExp("/patient/appointments/self-service/" + id + "/book$"));
  assert.equal(sends[0][1].text.preview_url, false);
});

test("portal menu ignores expired, unrecognized and unauthorized routing", async () => {
  let claims = 0;
  const handler = createWhatsAppHandlers({ ...config, portalOrigin: "https://app.example.test" }, async () => {
    claims++;
    return null;
  }, async () => assert.fail("Expected no provider send"));
  const now = Math.floor(Date.now() / 1000);
  const message = { id: "synthetic-expired", type: "text", from: recipient, timestamp: String(now - 90_000), text: { body: "REPORTS" } };
  const messages = [message, { ...message, id: "unknown", timestamp: String(now), text: { body: "unknown topic" } },
    { ...message, id: "no-route", timestamp: String(now), text: { body: "REPORTS" } }];
  assert.equal((await handler.receive(inbound({ messages }))).status, 200);
  assert.equal(claims, 1);
});
