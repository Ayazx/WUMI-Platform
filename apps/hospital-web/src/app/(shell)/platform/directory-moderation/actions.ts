"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { publicErrorCode } from "@/lib/errors";
import { createServerSupabase } from "@/lib/supabase/server";

const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const STATUSES = ["pending_review", "published", "unpublished", "draft", "suspended"];

/** Publish, unpublish or reject one listing. Codes only in the URL, never names or reasons. */
export async function decideListing(formData: FormData) {
  const field = (k: string) => String(formData.get(k) ?? "").trim();
  const tab = STATUSES.includes(field("tab")) ? field("tab") : "pending_review";
  const back = (key: "ok" | "err", value: string) => redirect(`/platform/directory-moderation?status=${tab}&${key}=${encodeURIComponent(value)}`);

  const kind = field("kind");
  const id = field("id");
  const decision = field("decision");
  const requestId = field("requestId");
  if (!["practitioner", "facility"].includes(kind) || !UUID.test(id) || !UUID.test(requestId)
      || !["publish", "unpublish", "reject"].includes(decision)) back("err", "invalid_argument");

  const evidence = kind === "facility" && decision === "publish"
    ? {
        licence_authority: field("licenceAuthority"),
        licence_number: field("licenceNumber"),
        checked_on: field("checkedOn"),
        attestation: formData.get("attestation") === "on",
        ...(field("registerUrl") ? { register_url: field("registerUrl") } : {}),
      }
    : {};

  const supabase = await createServerSupabase();
  const { error } = await supabase.rpc("api_publish_listing", {
    p_kind: kind, p_id: id, p_decision: decision, p_reason: field("reason") || null, p_evidence: evidence, p_request_id: requestId,
  });
  if (error) back("err", publicErrorCode(error.message));
  revalidatePath("/platform/directory-moderation");
  back("ok", decision);
}
