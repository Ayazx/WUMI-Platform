"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireFacilityOrRedirect } from "@/lib/action-helpers";
import { publicErrorCode } from "@/lib/errors";
import { createServerSupabase } from "@/lib/supabase/server";

const resultsPath = "/worklist/results";

function finish(error: { message: string } | null, confirmed: boolean, success: string): never {
  if (error || !confirmed) {
    redirect(`${resultsPath}?err=${encodeURIComponent(error ? publicErrorCode(error.message) : "result_not_confirmed")}`);
  }
  revalidatePath(resultsPath);
  redirect(`${resultsPath}?ok=${success}`);
}

export async function acknowledgeResult(form: FormData) {
  const supabase = await createServerSupabase();
  const facility = await requireFacilityOrRedirect(supabase, resultsPath);
  const { data, error } = await supabase.rpc("api_acknowledge_critical_result", {
    p_alert_id: String(form.get("alertId") ?? ""),
    p_organization_id: facility.organization_id,
    p_action_taken: "Receipt acknowledged. Clinical follow-up recorded separately.",
  });
  finish(error, data?.acknowledged === true, "acknowledged");
}

export async function recordResultFollowUp(form: FormData) {
  const supabase = await createServerSupabase();
  const facility = await requireFacilityOrRedirect(supabase, resultsPath);
  const { data, error } = await supabase.rpc("api_record_critical_result_follow_up", {
    p_alert_id: String(form.get("alertId") ?? ""),
    p_organization_id: facility.organization_id,
    p_acknowledged_at: String(form.get("acknowledgedAt") ?? ""),
    p_action: String(form.get("action") ?? ""),
  });
  finish(error, data?.recorded === true, "recorded");
}
