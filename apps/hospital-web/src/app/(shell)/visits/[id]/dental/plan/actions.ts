"use server";

import { notFound, redirect } from "next/navigation";
import { requireFacilityOrRedirect } from "@/lib/action-helpers";
import { dentalStageWorkspaceEnabled } from "@/lib/dental-stage";
import { createServerSupabase } from "@/lib/supabase/server";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const localTimestamp = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;
const labErrors = new Set([
  "dental_case_link_unavailable", "dental_case_unavailable", "dental_case_not_received",
  "stale_dental_case", "stage_completed", "not_authorized", "facility_frozen",
  "invalid_dental_case_due_time", "dental_case_due_in_past", "request_conflict",
]);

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

export async function addStageLabCase(visit: string, form: FormData) {
  if (!dentalStageWorkspaceEnabled()) notFound();
  const path = `/visits/${encodeURIComponent(visit)}/dental/plan`;
  const supabase = await createServerSupabase();
  const facility = await requireFacilityOrRedirect(supabase, path);
  const stage = String(form.get("stage") ?? "");
  const appointment = String(form.get("appointment") ?? "");
  const request = String(form.get("request") ?? "");
  const due = String(form.get("due") ?? "");
  if (![stage, appointment, request].every(value => uuid.test(value)) || !localTimestamp.test(due)) {
    redirect(`${path}?err=invalid_arguments`);
  }
  const { data, error } = await supabase.rpc("api_create_dental_lab_case", {
    p_organization_id: facility.id,
    p_appointment_id: appointment,
    p_stage_id: stage,
    p_laboratory: String(form.get("lab") ?? "").trim(),
    p_reference: String(form.get("reference") ?? "").trim(),
    p_due_local: due,
    p_request_id: request,
  });
  const reason = error?.message ?? "";
  if (error || data?.ok !== true) {
    redirect(`${path}?err=${labErrors.has(reason) ? reason : "invalid_arguments"}`);
  }
  redirect(`${path}?saved=lab-added`);
}

export async function acceptStageLabCase(visit: string, form: FormData) {
  if (!dentalStageWorkspaceEnabled()) notFound();
  const path = `/visits/${encodeURIComponent(visit)}/dental/plan`;
  const supabase = await createServerSupabase();
  const facility = await requireFacilityOrRedirect(supabase, path);
  const id = String(form.get("case") ?? "");
  const version = Number(form.get("version"));
  if (!uuid.test(visit) || !uuid.test(id) || !Number.isInteger(version) || version <= 0 || version > 2147483647) {
    redirect(`${path}?err=invalid_arguments`);
  }
  const { data, error } = await supabase.rpc("api_accept_dental_lab_case", {
    p_organization_id: facility.id,
    p_encounter_id: visit,
    p_case_id: id,
    p_expected_version: version,
  });
  const reason = error?.message ?? "";
  if (error || data?.ok !== true) {
    redirect(`${path}?err=${labErrors.has(reason) ? reason : "invalid_arguments"}`);
  }
  redirect(`${path}?saved=lab-accepted`);
}
