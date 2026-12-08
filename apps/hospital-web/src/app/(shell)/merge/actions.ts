"use server";

import { publicErrorCode } from "@/lib/errors";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireFacilityOrRedirect } from "@/lib/action-helpers";
import { createServerSupabase } from "@/lib/supabase/server";

/**
 * Merges two records for one person (ADR-0012). Every rule lives in the database — permission,
 * reason, chains, claimed accounts, facility boundary — so this action only turns two app ids into
 * ids and passes the refusal straight through.
 */
export async function mergeRecords(formData: FormData) {
  const supabase = await createServerSupabase();
  await requireFacilityOrRedirect(supabase, "/merge");
  const survivorAppId = String(formData.get("survivorAppId") ?? "").trim();
  const duplicateAppId = String(formData.get("duplicateAppId") ?? "").trim();
  const reason = String(formData.get("reason") ?? "").trim();

  const find = async (appId: string) => {
    const { data, error } = await supabase.rpc("api_find_patient_for_merge", { p_app_id: appId });
    // A record this facility does not manage is refused as not_authorized; say what that means here.
    if (error) redirect(`/merge?err=${encodeURIComponent(publicErrorCode(error.message) === "not_authorized" ? "merge_outside_facility" : publicErrorCode(error.message))}`);
    return (data ?? {}) as { id?: string; merged_into?: string | null };
  };

  const survivor = await find(survivorAppId);
  const duplicate = await find(duplicateAppId);
  if (!survivor.id || !duplicate.id) redirect("/merge?err=not_found");
  if (survivor.merged_into) redirect("/merge?err=patient_merged");
  if (duplicate.merged_into) redirect("/merge?err=patient_merged");

  const { error } = await supabase.rpc("api_merge_patient", {
    p_duplicate_id: duplicate.id,
    p_survivor_id: survivor.id,
    p_reason: reason,
  });
  if (error) redirect(`/merge?err=${encodeURIComponent(publicErrorCode(error.message))}`);

  revalidatePath("/merge");
  redirect(`/merge?ok=${encodeURIComponent(survivorAppId)}`);
}
