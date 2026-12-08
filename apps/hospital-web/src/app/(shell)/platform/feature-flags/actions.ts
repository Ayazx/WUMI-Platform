"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { publicErrorCode } from "@/lib/errors";
import { createServerSupabase } from "@/lib/supabase/server";

const path = "/platform/feature-flags";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function setDentalEnabled(formData: FormData) {
  const facilityId = String(formData.get("facilityId") ?? "");
  const enabled = String(formData.get("enabled") ?? "");
  if (!UUID.test(facilityId) || (enabled !== "true" && enabled !== "false")) redirect(`${path}?err=invalid_argument`);
  const supabase = await createServerSupabase();
  const { error } = await supabase.rpc("api_set_dental_enabled", {
    p_facility_id: facilityId,
    p_enabled: enabled === "true",
    p_reason: String(formData.get("reason") ?? "").trim(),
  });
  if (error) redirect(`${path}?err=${encodeURIComponent(publicErrorCode(error.message))}#dental`);
  revalidatePath(path);
  redirect(`${path}?ok=dental-${enabled === "true" ? "on" : "off"}&name=${encodeURIComponent(String(formData.get("name") ?? ""))}#dental`);
}

export async function setFeatureFlag(formData: FormData) {
  const key = String(formData.get("key") ?? "").trim();
  const enabled = String(formData.get("enabled") ?? "");
  const reason = String(formData.get("reason") ?? "").trim();
  const requestId = String(formData.get("requestId") ?? "");

  if (!key || (enabled !== "true" && enabled !== "false") || !UUID.test(requestId)) {
    redirect(`${path}?err=invalid_argument`);
  }

  const supabase = await createServerSupabase();
  const { error } = await supabase.rpc("api_set_feature_flag", {
    p_key: key,
    p_enabled: enabled === "true",
    p_reason: reason,
    p_request_id: requestId,
  });
  if (error) redirect(`${path}?err=${encodeURIComponent(publicErrorCode(error.message))}`);

  revalidatePath(path);
  redirect(`${path}?ok=${enabled === "true" ? "on" : "off"}&key=${encodeURIComponent(key)}`);
}
