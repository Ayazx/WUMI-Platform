"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createServerSupabase } from "@/lib/supabase/server";

const back = (key: string, value: string) =>
  redirect(`/platform?${key}=${encodeURIComponent(value)}`);

export async function reviewOrganizationApplication(formData: FormData) {
  const supabase = await createServerSupabase();

  const organizationId = String(formData.get("organizationId") ?? "").trim();
  const decision = String(formData.get("decision") ?? "").trim();
  const reason = String(formData.get("reason") ?? "").trim();

  if (!organizationId || (decision !== "approve" && decision !== "reject")) {
    back("err", "invalid_decision");
  }
  if (decision === "reject" && !reason) {
    back("err", "rejection_reason_required");
  }

  const { error } = await supabase.rpc("api_review_organization_application", {
    p_organization_id: organizationId,
    p_decision: decision,
    p_reason: reason || null,
  });

  if (error) back("err", error.message);

  revalidatePath("/platform");
  revalidatePath("/onboarding/register-organization");
  back("ok", decision === "approve" ? "approved" : "rejected");
}
