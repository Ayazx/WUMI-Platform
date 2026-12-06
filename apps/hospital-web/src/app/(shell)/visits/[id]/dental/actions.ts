"use server";

import { notFound, redirect } from "next/navigation";
import { createServerSupabase } from "@/lib/supabase/server";
import { requireFacilityOrRedirect } from "@/lib/action-helpers";
import { dentalStageWorkspaceEnabled } from "@/lib/dental-stage";

const field = (form: FormData, key: string) => String(form.get(key) ?? "");

export async function saveDentalStage(id: string, form: FormData) {
  if (!dentalStageWorkspaceEnabled()) notFound();
  const path = `/visits/${encodeURIComponent(id)}/dental`;
  const supabase = await createServerSupabase();
  const facility = await requireFacilityOrRedirect(supabase, path);
  const { data, error } = await supabase.rpc("api_create_dental_stage", {
    p_organization_id: facility.id,
    p_encounter_id: id,
    p_service_id: field(form, "service"),
    p_tooth: field(form, "tooth"),
    p_surface: field(form, "surface"),
    p_recall_due: field(form, "recall") || null,
    p_request_id: field(form, "request"),
  });
  redirect(`${path}?result=${!error && data?.ok ? "saved" : "failed"}`);
}

export async function completeDentalStage(id: string, form: FormData) {
  if (!dentalStageWorkspaceEnabled()) notFound();
  const path = `/visits/${encodeURIComponent(id)}/dental`;
  const supabase = await createServerSupabase();
  const facility = await requireFacilityOrRedirect(supabase, path);
  const { data, error } = await supabase.rpc("api_complete_dental_stage", {
    p_organization_id: facility.id,
    p_stage_id: field(form, "stage"),
    p_completion_encounter_id: id,
  });
  if (error?.message === "dental_lab_acceptance_required") {
    redirect(`${path}?result=lab-pending`);
  }
  if (error?.message === "dental_fitting_encounter_required") {
    redirect(`${path}?result=fitting-visit`);
  }
  redirect(`${path}?result=${!error && data?.ok ? "completed" : "failed"}`);
}

export async function closeDentalRecall(id: string, form: FormData) {
  if (!dentalStageWorkspaceEnabled()) notFound();
  const path = `/visits/${encodeURIComponent(id)}/dental`;
  const supabase = await createServerSupabase();
  const facility = await requireFacilityOrRedirect(supabase, path);
  const { data, error } = await supabase.rpc("api_close_dental_recall", {
    p_organization_id: facility.id,
    p_stage_id: field(form, "stage"),
  });
  redirect(`${path}?result=${!error && data?.ok ? "recalled" : "failed"}`);
}
