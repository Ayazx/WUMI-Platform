"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireActiveFacility } from "@/lib/facility-context";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createServerSupabase } from "@/lib/supabase/server";

/** Every path here lands back on /operations with the RPC's own code, never a bare "error". */
const back = (key: string, value: string) =>
  redirect(`/operations?${key}=${encodeURIComponent(value)}`);

/** Fail closed with the named refusal; never fall back to a client org id. */
async function actionOrganizationId(supabase: SupabaseClient) {
  try {
    return (await requireActiveFacility(supabase)).organization_id;
  } catch (error) {
    back("err", error instanceof Error ? error.message : "not_authorized");
    throw error;
  }
}

export async function setFreeze(formData: FormData) {
  const supabase = await createServerSupabase();
  const organizationId = await actionOrganizationId(supabase);
  const frozen = String(formData.get("frozen") ?? "") === "true";
  const reason = String(formData.get("reason") ?? "").trim();

  const { error } = await supabase.rpc("api_set_facility_freeze", {
    p_organization_id: organizationId,
    p_frozen: frozen,
    p_reason: reason,
  });
  if (error) back("err", error.message);

  revalidatePath("/operations");
  back("ok", frozen ? "frozen" : "unfrozen");
}

export async function logIncident(formData: FormData) {
  const supabase = await createServerSupabase();
  const organizationId = await actionOrganizationId(supabase);
  const severity = String(formData.get("severity") ?? "");
  const title = String(formData.get("title") ?? "").trim();

  const { error } = await supabase.rpc("api_log_incident", {
    p_organization_id: organizationId,
    p_severity: severity,
    p_title: title,
  });
  if (error) back("err", error.message);

  revalidatePath("/operations");
  back("ok", "logged");
}

export async function acknowledgeIncident(formData: FormData) {
  const supabase = await createServerSupabase();
  const { error } = await supabase.rpc("api_acknowledge_incident", {
    p_incident_id: String(formData.get("incidentId") ?? ""),
  });
  if (error) back("err", error.message);

  revalidatePath("/operations");
  back("ok", "acknowledged");
}

export async function resolveIncident(formData: FormData) {
  const supabase = await createServerSupabase();
  const { error } = await supabase.rpc("api_resolve_incident", {
    p_incident_id: String(formData.get("incidentId") ?? ""),
    p_summary: String(formData.get("summary") ?? "").trim(),
  });
  if (error) back("err", error.message);

  revalidatePath("/operations");
  back("ok", "resolved");
}
