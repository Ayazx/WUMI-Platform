"use server";

import { notFound, redirect } from "next/navigation";
import { requireFacilityOrRedirect } from "@/lib/action-helpers";
import { dentalStageWorkspaceEnabled } from "@/lib/dental-stage";
import { createServerSupabase } from "@/lib/supabase/server";

export async function createDentalPlan(visit: string, form: FormData) {
  if (!dentalStageWorkspaceEnabled()) notFound();
  const path = `/visits/${encodeURIComponent(visit)}/dental/plan`;
  const supabase = await createServerSupabase();
  const facility = await requireFacilityOrRedirect(supabase, path);
  const { data, error } = await supabase.rpc("api_create_dental_plan", {
    p_organization_id: facility.id,
    p_encounter_id: visit,
    p_title: form.get("title"),
    p_request_id: form.get("request"),
  });
  redirect(`${path}?saved=${!error && data?.ok ? "yes" : "no"}`);
}

export async function linkDentalPlanStage(visit: string, form: FormData) {
  if (!dentalStageWorkspaceEnabled()) notFound();
  const path = `/visits/${encodeURIComponent(visit)}/dental/plan`;
  const supabase = await createServerSupabase();
  const facility = await requireFacilityOrRedirect(supabase, path);
  const { data, error } = await supabase.rpc("api_link_dental_plan_stage", {
    p_organization_id: facility.id,
    p_encounter_id: visit,
    p_stage_id: form.get("stage"),
    p_plan_id: form.get("plan"),
    p_appointment_id: form.get("appointment") || null,
  });
  redirect(`${path}?saved=${!error && data?.ok ? "yes" : "no"}`);
}
