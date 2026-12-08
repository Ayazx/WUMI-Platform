"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireFacilityOrRedirect } from "@/lib/action-helpers";
import { createServerSupabase } from "@/lib/supabase/server";
import { labErrorCode } from "@/components/lab/copy";

const path = "/lab/catalog";
type Operation = "propose" | "approve" | "retire";

export async function changeLabPolicy(expectedFacility: string, operation: Operation, form: FormData) {
  const supabase = await createServerSupabase();
  const facility = await requireFacilityOrRedirect(supabase, path);
  if (facility.id !== expectedFacility) redirect(`${path}?err=facility_changed`);

  const field = (key: string) => String(form.get(key) ?? "").trim();
  const optional = (key: string) => field(key) || null;
  // datetime-local carries no zone; the form labels it clinic time (Pakistan, UTC+5).
  const effective = field("effective") ? new Date(`${field("effective").slice(0, 16)}:00+05:00`) : new Date();
  if (Number.isNaN(effective.getTime())) redirect(`${path}?err=invalid_argument`);
  let result;
  switch (operation) {
    case "propose":
      result = await supabase.rpc("api_propose_lab_analyzer_policy", {
        p_facility_id: facility.id, p_loinc_code: field("analyte"), p_analyzer_name: field("analyzer"),
        p_method_name: field("method"), p_specimen_type: field("specimen"), p_unit: field("unit"),
        p_age_group: field("age"), p_sex_scope: field("sex"),
        p_ref_low: optional("ref_low"), p_ref_high: optional("ref_high"), p_decision_limit_note: optional("decision"),
        p_critical_low: optional("critical_low"), p_critical_high: optional("critical_high"),
        p_effective_from: effective.toISOString(),
        p_request_id: field("request"),
      });
      break;
    case "approve":
      result = await supabase.rpc("api_approve_lab_analyzer_policy", {
        p_facility_id: facility.id, p_policy_id: field("policy"), p_stepup_password: String(form.get("password") ?? ""),
      });
      break;
    case "retire":
      result = await supabase.rpc("api_retire_lab_analyzer_policy", { p_facility_id: facility.id, p_policy_id: field("policy") });
      break;
    default:
      redirect(`${path}?err=invalid_argument`);
  }
  if (result.error || result.data?.ok !== true) redirect(`${path}?err=${labErrorCode(result.error?.message)}`);
  revalidatePath(path);
  redirect(`${path}?saved=${operation}`);
}
