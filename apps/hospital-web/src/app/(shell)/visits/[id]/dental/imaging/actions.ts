"use server";

import { notFound, redirect } from "next/navigation";
import { requireFacilityOrRedirect } from "@/lib/action-helpers";
import { dentalStageWorkspaceEnabled } from "@/lib/dental-stage";
import { createServerSupabase } from "@/lib/supabase/server";

export async function linkImagingReference(id: string, form: FormData) {
  if (!dentalStageWorkspaceEnabled()) notFound();
  const path = `/visits/${encodeURIComponent(id)}/dental/imaging`;
  const supabase = await createServerSupabase();
  const facility = await requireFacilityOrRedirect(supabase, path);
  const { data, error } = await supabase.rpc("api_link_dental_imaging_reference", {
    p_organization_id: facility.id, p_encounter_id: id,
    // FB-D41: system codes are stored lower-case; staff type them as they appear in their PACS.
    p_source_system: String(form.get("source") ?? "").trim().toLowerCase(), p_external_reference: form.get("reference"),
    p_modality: form.get("modality"), p_study_date: form.get("date"),
  });
  redirect(`${path}?saved=${data?.ok && !error ? "yes" : "no"}`);
}

export async function voidImagingReference(id: string, form: FormData) {
  if (!dentalStageWorkspaceEnabled()) notFound();
  const path = `/visits/${encodeURIComponent(id)}/dental/imaging`;
  const supabase = await createServerSupabase();
  const facility = await requireFacilityOrRedirect(supabase, path);
  const { data, error } = await supabase.rpc("api_void_dental_imaging_reference", {
    p_organization_id: facility.id, p_encounter_id: id, p_id: form.get("referenceId"),
  });
  redirect(`${path}?saved=${data?.ok && !error ? "yes" : "no"}`);
}
