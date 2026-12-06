import test from "node:test";
import assert from "node:assert/strict";
import { evaluateMetaWhatsAppReadiness } from "../src/lib/meta-whatsapp-readiness.ts";

test("Meta WhatsApp readiness stays disabled when WHATSAPP_ENABLED is not true", () => {
  const res = evaluateMetaWhatsAppReadiness({});
  assert.deepEqual(res, {
    whatsappReady: false,
    voiceCallingReady: false,
    mode: "disabled",
    missingPrerequisites: [],
  });
});

test("Meta WhatsApp readiness fails closed when enabled with missing credentials", () => {
  const res = evaluateMetaWhatsAppReadiness({
    WHATSAPP_ENABLED: "true",
    META_WA_PHONE_NUMBER_ID: "1234567890",
  });
  assert.equal(res.whatsappReady, false);
  assert.equal(res.voiceCallingReady, false);
  assert.equal(res.mode, "misconfigured_fail_closed");
  assert.deepEqual(res.missingPrerequisites, [
    "META_WA_ACCESS_TOKEN",
    "META_WA_VERIFY_TOKEN",
    "META_WA_APP_SECRET",
  ]);
});

test("Meta WhatsApp and Voice Calling report ready only when all prerequisites are present", () => {
  const res = evaluateMetaWhatsAppReadiness({
    WHATSAPP_ENABLED: "true",
    META_WA_ACCESS_TOKEN: "token-placeholder",
    META_WA_PHONE_NUMBER_ID: "1234567890",
    META_WA_VERIFY_TOKEN: "verify-placeholder",
    META_WA_APP_SECRET: "secret-placeholder",
    META_WA_CALLING_ENABLED: "true",
  });
  assert.equal(res.whatsappReady, true);
  assert.equal(res.voiceCallingReady, true);
  assert.equal(res.mode, "ready");
  assert.deepEqual(res.missingPrerequisites, []);
});
