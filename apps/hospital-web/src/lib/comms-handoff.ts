export type ChannelKind = "whatsapp" | "voice";

export type ChannelConfigInput = {
  channel: ChannelKind;
  senderVerified: boolean;
  consentTemplateApproved: boolean;
  callingApiEntitled: boolean;
  enabled: boolean;
};

export type HandoffAction = "claim" | "resolve" | "escalate";

export type FollowUpSourceType =
  | "consultation_note"
  | "dental_recall"
  | "lab_followup"
  | "referral"
  | "downtime_reconcile";

export type FollowUpCloseStatus = "completed" | "escalated" | "cancelled";

/**
 * Mirrors the fail-closed DB constraint in 20261206000256_comms_handoff_and_closed_loop_ops.sql.
 */
export function validateChannelActivation(input: ChannelConfigInput): {
  allowed: boolean;
  reason: string | null;
} {
  if (!input.enabled) return { allowed: true, reason: null };
  if (!input.senderVerified) {
    return { allowed: false, reason: "sender_not_verified" };
  }
  if (!input.consentTemplateApproved) {
    return { allowed: false, reason: "consent_template_not_approved" };
  }
  if (input.channel === "voice" && !input.callingApiEntitled) {
    return { allowed: false, reason: "calling_api_not_entitled" };
  }
  return { allowed: true, reason: null };
}

export function validateHandoffResolution(
  action: string,
  note: string,
  expectedVersion: number,
): { valid: boolean; reason: string | null } {
  if (!["claim", "resolve", "escalate"].includes(action)) {
    return { valid: false, reason: "invalid_argument" };
  }
  if (!Number.isInteger(expectedVersion) || expectedVersion < 1) {
    return { valid: false, reason: "invalid_argument" };
  }
  const trimmed = note.trim();
  if ((action === "resolve" || action === "escalate") && (trimmed.length < 5 || trimmed.length > 2000)) {
    return { valid: false, reason: "note_required" };
  }
  return { valid: true, reason: null };
}

const VALID_SOURCES = new Set<string>([
  "consultation_note",
  "dental_recall",
  "lab_followup",
  "referral",
  "downtime_reconcile",
]);

export function validateFollowUpTask(input: {
  sourceType: string;
  title: string;
  dueAt: string;
}): { valid: boolean; reason: string | null } {
  if (!VALID_SOURCES.has(input.sourceType)) {
    return { valid: false, reason: "invalid_argument" };
  }
  const title = input.title.trim();
  if (title.length < 3 || title.length > 160) {
    return { valid: false, reason: "invalid_argument" };
  }
  const parsed = Date.parse(input.dueAt);
  if (!Number.isFinite(parsed)) {
    return { valid: false, reason: "invalid_argument" };
  }
  return { valid: true, reason: null };
}
