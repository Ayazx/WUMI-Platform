"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { publicErrorCode } from "@/lib/errors";
import {
  buildReviewEvidence,
  decisionNeedsEvidence,
  decisionNeedsReason,
  REVIEW_DECISIONS,
  type ReviewDecision,
} from "@/lib/practitioner-onboarding";
import { createServerSupabase } from "@/lib/supabase/server";

export async function reviewPractitioner(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  const back = (key: "ok" | "err", value: string): never =>
    redirect(`/platform/practitioner-verifications/${encodeURIComponent(id)}?${key}=${encodeURIComponent(value)}`);
  if (!/^[0-9a-f-]{36}$/i.test(id)) redirect("/platform/practitioner-verifications?err=invalid_argument");

  const decision = String(formData.get("decision") ?? "") as ReviewDecision;
  if (!REVIEW_DECISIONS.includes(decision)) back("err", "invalid_decision");
  const reason = String(formData.get("reason") ?? "").trim();
  if (decisionNeedsReason(decision) && reason.length < 5) back("err", "reason_required");

  let evidence: unknown = null;
  if (decisionNeedsEvidence(decision)) {
    const fields = Object.fromEntries([...formData.entries()].filter(([, v]) => typeof v === "string")) as Record<string, string>;
    const codes = formData.getAll("claimed_code").map(String);
    const built = buildReviewEvidence(fields, codes);
    if ("error" in built) back("err", built.error);
    evidence = (built as { evidence: unknown }).evidence;
  }

  const requestId = String(formData.get("requestId") ?? "");
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.rpc("api_review_practitioner_verification", {
    p_id: id,
    p_decision: decision,
    p_evidence: evidence,
    p_reason: reason || null,
    p_request_id: /^[0-9a-f-]{36}$/i.test(requestId) ? requestId : crypto.randomUUID(),
  });
  if (error) back("err", publicErrorCode(error.message));
  revalidatePath("/platform/practitioner-verifications", "layout");
  const result = (data as { status?: string; awaiting_second_approval?: boolean; reason?: string } | null) ?? {};
  back("ok", result.awaiting_second_approval ? "first_approval" : result.reason ?? result.status ?? "saved");
}
