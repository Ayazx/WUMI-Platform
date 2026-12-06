import "server-only";

import { dentalStageWorkspaceEnabled } from "@/lib/dental-stage";

type ScribeSettings = {
  origin: string;
  secret: string;
  draftModel: string;
  transcriptionModel: string | null;
};

export function dentalScribeSettings(organizationId: string): ScribeSettings | null {
  if (!dentalStageWorkspaceEnabled() || process.env.WUMI_DENTAL_SCRIBE_PROVIDER !== "openai" ||
      process.env.WUMI_DENTAL_SCRIBE_DATA_PROCESSING_APPROVED !== "true") return null;

  const allowlist = process.env.WUMI_DENTAL_SCRIBE_APPROVED_FACILITIES?.split(",").map(id => id.trim().toLowerCase());
  if (!allowlist?.includes(organizationId.toLowerCase())) return null;

  const secret = process.env.WUMI_DENTAL_SCRIBE_OPENAI_KEY?.trim();
  const draftModel = process.env.WUMI_DENTAL_SCRIBE_OPENAI_MODEL?.trim();
  if (!secret || !draftModel) return null;

  try {
    const url = new URL(process.env.WUMI_DENTAL_SCRIBE_AUTHORIZED_ORIGIN ?? "");
    const local = process.env.NODE_ENV !== "production" && ["localhost", "127.0.0.1"].includes(url.hostname);
    if ((!local && url.protocol !== "https:") || url.href !== url.origin + "/") return null;
    return { origin: url.origin, secret, draftModel,
      transcriptionModel: process.env.WUMI_DENTAL_SCRIBE_TRANSCRIPTION_MODEL?.trim() || null };
  } catch {
    return null;
  }
}

export function dentalScribeEnabled(organizationId: string) {
  return dentalScribeSettings(organizationId) !== null;
}
