/**
 * Fail-closed Meta WhatsApp Cloud API & Calling API production readiness evaluator.
 * Never logs or exposes raw tokens, secrets, or phone numbers.
 */

export type MetaReadinessEnv = {
  WHATSAPP_ENABLED?: string;
  META_WA_ACCESS_TOKEN?: string;
  META_WA_PHONE_NUMBER_ID?: string;
  META_WA_VERIFY_TOKEN?: string;
  META_WA_APP_SECRET?: string;
  META_WA_CALLING_ENABLED?: string;
};

export type MetaReadinessReport = {
  whatsappReady: boolean;
  voiceCallingReady: boolean;
  mode: "disabled" | "misconfigured_fail_closed" | "ready";
  missingPrerequisites: string[];
};

function hasNonEmpty(value: string | undefined): boolean {
  return typeof value === "string" && value.trim().length > 0;
}

export function evaluateMetaWhatsAppReadiness(env: MetaReadinessEnv): MetaReadinessReport {
  const enabled = env.WHATSAPP_ENABLED?.trim().toLowerCase() === "true";
  const callingRequested = env.META_WA_CALLING_ENABLED?.trim().toLowerCase() === "true";

  if (!enabled) {
    return {
      whatsappReady: false,
      voiceCallingReady: false,
      mode: "disabled",
      missingPrerequisites: [],
    };
  }

  const missing: string[] = [];
  if (!hasNonEmpty(env.META_WA_ACCESS_TOKEN)) missing.push("META_WA_ACCESS_TOKEN");
  if (!hasNonEmpty(env.META_WA_PHONE_NUMBER_ID)) missing.push("META_WA_PHONE_NUMBER_ID");
  if (!hasNonEmpty(env.META_WA_VERIFY_TOKEN)) missing.push("META_WA_VERIFY_TOKEN");
  if (!hasNonEmpty(env.META_WA_APP_SECRET)) missing.push("META_WA_APP_SECRET");

  const whatsappReady = missing.length === 0;
  const voiceCallingReady = whatsappReady && callingRequested;

  return {
    whatsappReady,
    voiceCallingReady,
    mode: whatsappReady ? "ready" : "misconfigured_fail_closed",
    missingPrerequisites: missing,
  };
}
