"use server";

import { redirect } from "next/navigation";
import { requireFacilityOrRedirect } from "@/lib/action-helpers";
import { createServerSupabase } from "@/lib/supabase/server";

const route = "/schedule/dental/lab";
const localTimestamp = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const reasons = new Set([
  "dental_case_link_unavailable", "dental_case_unavailable", "stale_dental_case",
  "invalid_dental_case_transition", "dental_case_due_required",
  "invalid_dental_case_due_time", "dental_case_due_in_past", "facility_frozen", "not_authorized", "request_conflict",
  "stale_dental_chair", "dental_chair_unavailable", "invalid_dental_resources", "stage_completed",
]);

function failed(error?: string): never {
  redirect(`${route}?err=${error && reasons.has(error) ? error : "invalid_arguments"}`);
}

async function caseContext(form: FormData) {
  const supabase = await createServerSupabase();
  const facility = await requireFacilityOrRedirect(supabase, route);
  if (facility.id !== form.get("facility")) failed("not_authorized");
  return { supabase, facility };
}

export async function createDentalLabCase(form: FormData) {
  const { supabase, facility } = await caseContext(form);
  const appointment = String(form.get("appointment") ?? "");
  const requestId = String(form.get("request") ?? "");
  const due = String(form.get("due") ?? "");
  if (!uuid.test(appointment) || !uuid.test(requestId) || !localTimestamp.test(due)) failed();
  const { error, data } = await supabase.rpc("api_create_dental_lab_case", {
    p_organization_id: facility.id,
    p_appointment_id: appointment,
    p_laboratory: String(form.get("lab") ?? "").trim(),
    p_reference: String(form.get("ref") ?? "").trim(),
    p_due_local: due,
    p_request_id: requestId,
  });
  if (error || data?.ok !== true) failed(error?.message);
  redirect(`${route}?ok=created`);
}

export async function updateDentalLabCase(form: FormData) {
  const { supabase, facility } = await caseContext(form);
  const id = String(form.get("case") ?? "");
  const status = String(form.get("status") ?? "");
  const version = Number(form.get("version"));
  const due = String(form.get("due") ?? "");
  if (!uuid.test(id) || !Number.isInteger(version) || version <= 0 || version > 2147483647
    || (due && !localTimestamp.test(due))) failed();
  const { error, data } = await supabase.rpc("api_update_dental_lab_case", {
    p_organization_id: facility.id,
    p_case_id: id,
    p_expected_version: version,
    p_status: status,
    p_due_local: due || null,
  });
  if (error || data?.ok !== true) failed(error?.message);
  redirect(`${route}?ok=updated`);
}

export async function reassignDentalChair(form: FormData) {
  const { supabase, facility } = await caseContext(form);
  const appointment = String(form.get("appointment") ?? "");
  const chair = String(form.get("chair") ?? "");
  const version = Number(form.get("chair_version"));
  if (!uuid.test(appointment) || !uuid.test(chair) || !Number.isInteger(version)
    || version <= 0 || version > 2147483647) failed();
  const { error, data } = await supabase.rpc("api_reassign_dental_chair", {
    p_organization_id: facility.id,
    p_appointment_id: appointment,
    p_chair_id: chair,
    p_expected_version: version,
  });
  if (error || data?.ok !== true) failed(error?.message ?? data?.reason);
  redirect(`${route}?ok=chair`);
}
