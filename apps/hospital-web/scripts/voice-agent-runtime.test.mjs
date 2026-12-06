import assert from "node:assert/strict";
import { createHash, createHmac } from "node:crypto";
import test from "node:test";
import { classifyBooking, createVoiceHandlers, evaluateBlackout, readVoiceConfig, voiceState } from "../src/lib/voice-agent-runtime.ts";

const facility = "70000000-0000-4000-8000-000000000001";
const bridgeId = "70000000-0000-4000-8000-000000000002";
const clock = 1796557800;
const root = "https://example.test/api/integrations/voice";
const config = {
  facility, hashKey: "h".repeat(32), bridgeSecret: "b".repeat(32),
  meta: { secret: "m".repeat(32), verify: "v".repeat(32), account: "12345", numberId: "67890" },
  twilio: { secret: "t".repeat(32), account: "AC" + "a".repeat(32), url: root + "/webhook?provider=twilio", number: "+12025550110" },
  livekit: { key: "API_test", secret: "l".repeat(32), trunk: "ST_test" },
};
const sampleCaller = "+12025550111";
const call = "CA" + "b".repeat(32);

function fixture(impl = args => ({ ok: true, id: args.p_request_id, status: "disambiguating" })) {
  const seen = [];
  const handlers = createVoiceHandlers(config, async (name, args) => {
    assert.equal(name, "api_record_voice_call_event");
    seen.push(args);
    return impl(args);
  }, () => clock);
  return { handlers, seen };
}

function bridge(payload, { route = "webhook", signedRoute = route, at = clock, signingKey = config.bridgeSecret } = {}) {
  const body = JSON.stringify({ provider: "twilio", facility, callId: call,
    caller: sampleCaller, direction: "inbound", id: bridgeId, event: "media", ...payload });
  const signature = createHmac("sha256", signingKey).update(`${at}.${signedRoute}.${body}`).digest("hex");
  return new Request(`${root}/${route}?provider=bridge`, { method: "POST", body,
    headers: { "x-wumi-voice-timestamp": String(at), "x-wumi-voice-signature": "sha256=" + signature } });
}

function meta({ numberId = config.meta.numberId, signingKey = config.meta.secret } = {}) {
  const body = JSON.stringify({ object: "whatsapp_business_account", entry: [{ id: config.meta.account, changes: [{
    field: "calls", value: { metadata: { phone_number_id: numberId }, calls: [{ id: "wacid.demo", type: "call",
      event: "connect", direction: "USER_INITIATED", from: sampleCaller, timestamp: "1796557800" }] },
  }] }] });
  return new Request(`${root}/webhook?provider=meta_calling`, { method: "POST", body,
    headers: { "x-hub-signature-256": "sha256=" + createHmac("sha256", signingKey).update(body).digest("hex") } });
}

function twilio(changes = {}, signedUrl = config.twilio.url) {
  const body = new URLSearchParams({ AccountSid: config.twilio.account, CallSid: call, Direction: "inbound",
    CallStatus: "in-progress", From: sampleCaller, To: config.twilio.number, SequenceNumber: "1", ...changes });
  const canonical = signedUrl + [...body.keys()].sort().map(key => key + body.get(key)).join("");
  return new Request(config.twilio.url, { method: "POST", body,
    headers: { "x-twilio-signature": createHmac("sha1", config.twilio.secret).update(canonical).digest("base64") } });
}

function livekit(changes = {}, expires = clock + 60, signedBody) {
  const body = JSON.stringify({ id: "EV_demo", event: "participant_joined", participant: { attributes: {
    "sip.trunkID": config.livekit.trunk, "sip.callID": "SIP_demo", "sip.phoneNumber": sampleCaller,
    "sip.ruleID": "SD_demo", ...changes } } });
  const segment = data => Buffer.from(JSON.stringify(data)).toString("base64url");
  const header = segment({ alg: "HS256" });
  const claims = segment({ iss: config.livekit.key, exp: expires, sha256: createHash("sha256").update(signedBody ?? body).digest("base64") });
  const token = `${header}.${claims}`;
  return new Request(`${root}/webhook?provider=livekit`, { method: "POST", body,
    headers: { authorization: token + "." + createHmac("sha256", config.livekit.secret).update(token).digest("base64url") } });
}

test("disabled and incomplete runtime configurations fail closed", () => {
  assert.equal(readVoiceConfig({ VOICE_AGENT_ENABLED: "1" }), null);
  assert.equal(readVoiceConfig({ VOICE_AGENT_ENABLED: "true", VOICE_AGENT_FACILITY_ID: facility, VOICE_CALLER_HASH_KEY: config.hashKey }), null);
});
test("a provider needs explicit entitlement and a signing secret", () => {
  const env = { VOICE_AGENT_ENABLED: "true", VOICE_AGENT_FACILITY_ID: facility, VOICE_CALLER_HASH_KEY: config.hashKey,
    VOICE_META_ACCOUNT_ID: config.meta.account, VOICE_META_NUMBER_ID: config.meta.numberId, VOICE_META_VERIFY_TOKEN: config.meta.verify };
  assert.equal(readVoiceConfig({ ...env, VOICE_META_APP_SECRET: config.meta.secret }), null);
  assert.equal(readVoiceConfig({ ...env, VOICE_META_ENTITLED: "true" }), null);
  assert.equal(readVoiceConfig({ ...env, VOICE_META_ENTITLED: "true", VOICE_META_APP_SECRET: config.meta.secret }).facility, facility);
});
test("bad raw Meta signature makes no database request", async () => {
  const { handlers, seen } = fixture();
  assert.equal((await handlers.ingest(meta({ signingKey: "invalid" }))).status, 401);
  assert.equal(seen.length, 0);
});
test("signed Meta call must match the configured receiving number", async () => {
  const { handlers, seen } = fixture();
  assert.equal((await handlers.ingest(meta({ numberId: "4" }))).status, 204);
  assert.equal((await handlers.ingest(meta())).status, 200);
  assert.equal(seen[0].p_event, "ringing");
});
test("Meta challenge requires the independent verification token", () => {
  const { handlers } = fixture();
  const challenge = token => new Request(`${root}/webhook?provider=meta_calling&hub.mode=subscribe&hub.challenge=123&hub.verify_token=${token}`);
  assert.equal(handlers.challenge(challenge(config.meta.verify)).status, 200);
  assert.equal(handlers.challenge(challenge("wrong")).status, 403);
});
test("Twilio normalizes signed form callbacks against canonical URL", async () => {
  const { handlers, seen } = fixture();
  assert.equal((await handlers.ingest(twilio({}, root))).status, 401);
  assert.equal((await handlers.ingest(twilio({ To: "+12025550112" }))).status, 204);
  assert.equal((await handlers.ingest(twilio())).status, 200);
  assert.equal(seen[0].p_event, "connected");
});
test("Twilio outbound status normalizes the remote leg", async () => {
  const { handlers, seen } = fixture();
  assert.equal((await handlers.ingest(twilio({ Direction: "outbound-api", From: config.twilio.number, To: sampleCaller, CallStatus: "no-answer" }))).status, 200);
  assert.equal(seen[0].p_direction, "outbound");
  assert.equal(seen[0].p_event, "missed");
});
test("LiveKit verifies body hash, issuer lifetime, and exact trunk", async () => {
  const { handlers, seen } = fixture();
  assert.equal((await handlers.ingest(livekit({}, clock + 15, "changed content"))).status, 401);
  assert.equal((await handlers.ingest(livekit({}, clock - 1))).status, 401);
  assert.equal((await handlers.ingest(livekit({ "sip.trunkID": "ST_other" }))).status, 204);
  assert.equal((await handlers.ingest(livekit())).status, 200);
  assert.equal(seen[0].p_provider, "livekit");
});
test("shared caller ID remains disambiguating and cannot authorize disclosure", async () => {
  const { handlers, seen } = fixture();
  const result = await handlers.ingest(bridge({ event: "connected", verified: true, patient: "ignored" }));
  assert.equal(result.status, 200);
  const payload = await result.json();
  assert.deepEqual(payload.events.map(event => [event.status, event.mayDisclose]), [["disambiguating", false]]);
  assert.match(seen[0].p_caller_hash, /^[a-f0-9]{64}$/);
  assert(!JSON.stringify(payload).includes(sampleCaller));
  assert.equal(voiceState("connected", {}).mayDisclose, false);
});
test("poor or missing quality asks for a staffed handoff", async () => {
  assert.equal(voiceState("media", { score: 0.54 }).reason, "poor_audio");
  assert.equal(voiceState("media", {}).reason, "poor_audio");
  const { handlers, seen } = fixture();
  await handlers.ingest(bridge({ audioQuality: 0.53, asrConfidence: 0.9, transcript: "Could I book an appointment?" }));
  assert.equal(seen[0].p_score, 0.53);
  assert.equal(seen[0].p_intent, null);
  assert.equal("transcript" in seen[0], false);
});
test("booking phrases emit a bounded intent without a transcript", async () => {
  const { handlers, seen } = fixture();
  await handlers.ingest(bridge({ asrConfidence: 0.55, transcript: "Could I reschedule my appointment?" }));
  assert.equal(seen[0].p_intent, "reschedule");
  assert.equal(classifyBooking("Cancel my appointment; book an appointment"), undefined);
});
test("overnight blackout uses the local start weekday and end is exclusive", () => {
  const policy = { timezone: "Asia/Karachi", windows: [{ days: [1], start: "21:00", end: "07:00" }] };
  assert.equal(evaluateBlackout(policy, new Date("2026-12-07T20:00:00Z")), true);
  assert.equal(evaluateBlackout(policy, new Date("2026-12-08T02:00:00Z")), false);
  assert.equal(voiceState("ringing", { blackout: true }).reason, "after_hours_blackout");
});
test("malformed and ambiguous blackout policies fail closed", () => {
  assert.equal(evaluateBlackout({}, new Date()), false);
  assert.equal(evaluateBlackout({ timezone: "Invalid", windows: [{}] }, new Date()), true);
  assert.equal(evaluateBlackout({ timezone: "UTC", windows: [{ days: [1], start: "00:00", end: "00:00" }] }, new Date()), true);
});
test("signed bridge callbacks are scoped to time, endpoint and facility", async () => {
  const { handlers, seen } = fixture();
  assert.equal((await handlers.ingest(bridge({}, { at: clock - 301 }))).status, 401);
  assert.equal((await handlers.ingest(bridge({ event: "missed" }, { route: "handoff", signedRoute: "webhook" }), true)).status, 401);
  assert.equal((await handlers.ingest(bridge({ facility: bridgeId }))).status, 401);
  assert.equal(seen.length, 0);
});
test("database readiness denial is propagated and persistence failure is retriable", async () => {
  const { handlers } = fixture(() => ({ ok: false, code: "voice_channel_disabled" }));
  assert.equal((await handlers.ingest(meta())).status, 409);
  const offline = fixture(() => { throw new Error("test failure"); });
  assert.equal((await offline.handlers.ingest(meta())).status, 503);
});
test("duplicate delivery keeps a stable request key and returns the recorded session", async () => {
  const ledger = new Set();
  const { handlers, seen } = fixture(args => {
    const replayed = ledger.has(args.p_request_id);
    ledger.add(args.p_request_id);
    return { ok: true, id: bridgeId, status: "missed", replayed };
  });
  const submit = () => handlers.ingest(bridge({ event: "missed" }, { route: "handoff" }), true);
  const first = (await (await submit()).json()).events[0];
  const second = (await (await submit()).json()).events[0];
  assert.equal(seen[0].p_request_id, seen[1].p_request_id);
  assert.equal(first.id, second.id);
  assert.equal(second.replayed, true);
});
test("oversized bodies are rejected before invocation", async () => {
  const { handlers, seen } = fixture();
  assert.equal((await handlers.ingest(bridge({ transcript: "x".repeat(100000) }))).status, 413);
  assert.equal(seen.length, 0);
});

test("dedicated ingress serves signed routes and has no workstation routes", async () => {
  const { createVoiceIngress } = await import("../src/lib/voice-agent-runtime.ts");
  const { handlers, seen } = fixture();
  const listener = createVoiceIngress(handlers);
  await new Promise(resolve => listener.listen(0, "127.0.0.1", resolve));
  try {
    const origin = `http://127.0.0.1:${listener.address().port}`;
    assert.equal((await fetch(origin + "/operations/communications/voice")).status, 404);
    const event = bridge({ event: "operator_requested" }, { route: "handoff" });
    const url = new URL(event.url);
    const response = await fetch(origin + url.pathname + url.search, {
      method: "POST", headers: event.headers, body: await event.text(),
    });
    assert.equal(response.status, 200);
    assert.equal(seen[0].p_event, "operator_requested");
  } finally {
    await new Promise(resolve => listener.close(resolve));
  }
});
