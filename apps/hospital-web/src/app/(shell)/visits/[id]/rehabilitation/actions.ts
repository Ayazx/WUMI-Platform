"use server";

import { notFound, redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireFacilityOrRedirect } from "@/lib/action-helpers";
import { createServerSupabase } from "@/lib/supabase/server";

const uuid = /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i;
const errors = new Set([
  "not_authorized", "rehabilitation_visit_not_editable", "invalid_argument", "request_conflict",
  "rehabilitation_plan_closed", "stale_rehabilitation_plan", "facility_frozen",
  "rehab_entitlement_exhausted", "rehab_entitlement_expired", "rehab_entitlement_exists",
]);
const field = (form: FormData, name: string) => String(form.get(name) ?? "").trim();

async function context(id: string) {
  if (!uuid.test(id)) notFound();
  const path = `/visits/${id}/rehabilitation`;
  const supabase = await createServerSupabase();
  const facility = await requireFacilityOrRedirect(supabase, path);
  return { path, supabase, facilityId: facility.organization_id };
}

function finish(path: string, ok: boolean, error?: string, saved = "yes"): never {
  if (!ok) redirect(`${path}?err=${error && errors.has(error) ? error : "save_failed"}`);
  revalidatePath("/patient");
  revalidatePath("/patient/records");
  redirect(`${path}?saved=${saved}`);
}

export async function createRehabilitationPlan(id: string, form: FormData) {
  const { path, supabase, facilityId } = await context(id);
  const request = field(form, "request");
  if (!uuid.test(request)) finish(path, false, "invalid_argument");
  const { data, error } = await supabase.rpc("api_create_rehabilitation_plan", {
    p_facility_id: facilityId,
    p_encounter_id: id,
    p_request_id: request,
    p_title: field(form, "title"),
    p_baseline: field(form, "baseline"),
    p_metric: field(form, "metric"),
    p_target: field(form, "target"),
    p_instructions: field(form, "instructions"),
    p_review_date: field(form, "review"),
  });
  finish(path, !error && data?.ok === true, error?.message);
}

export async function updateRehabilitationPlan(id: string, form: FormData) {
  const { path, supabase, facilityId } = await context(id);
  const request = field(form, "request");
  const plan = field(form, "plan");
  const version = Number(field(form, "version"));
  const kind = field(form, "kind");
  if (!uuid.test(request) || !uuid.test(plan) || !Number.isSafeInteger(version)
    || version < 1 || version > 2147483647 || !["progress", "discharge"].includes(kind)) {
    finish(path, false, "invalid_argument");
  }
  const { data, error } = await supabase.rpc("api_record_rehabilitation_update", {
    p_facility_id: facilityId,
    p_encounter_id: id,
    p_plan_id: plan,
    p_request_id: request,
    p_version: version,
    p_kind: kind,
    p_note: field(form, "note"),
    p_current: field(form, "current"),
    p_review_date: field(form, "review") || null,
    p_disposition: field(form, "disposition") || null,
    p_instructions: field(form, "instructions") || null,
  });
  finish(path, !error && data?.ok === true, error?.message);
}

export async function consumeRehabEntitlement(id: string, form: FormData) {
  const { path, supabase, facilityId } = await context(id);
  const entitlementId = field(form, "entitlementId");
  if (!uuid.test(entitlementId)) finish(path, false, "invalid_argument");
  const { data, error } = await supabase.rpc("api_consume_rehab_entitlement", {
    p_facility_id: facilityId,
    p_entitlement_id: entitlementId,
  });
  finish(path, !error && data?.ok === true, error?.message, "session");
}

export async function recordRehabEntitlement(id: string, form: FormData) {
  const { path, supabase, facilityId } = await context(id);
  const plan = field(form, "plan");
  const sessions = Number(field(form, "sessions"));
  if (!uuid.test(plan) || !Number.isInteger(sessions) || sessions < 1 || sessions > 100) {
    finish(path, false, "invalid_argument");
  }
  const { data, error } = await supabase.rpc("api_record_rehab_entitlement", {
    p_facility_id: facilityId,
    p_encounter_id: id,
    p_plan_id: plan,
    p_authorized_sessions: sessions,
    p_valid_until: field(form, "validUntil"),
    p_payer_ref: field(form, "payerRef"),
  });
  finish(path, !error && data?.ok === true, error?.message, "entitlement");
}

export async function recordRehabPlateauAndReferral(id: string, form: FormData) {
  const { path, supabase, facilityId } = await context(id);
  const request = field(form, "request");
  const plan = field(form, "plan");
  const eventKind = field(form, "eventKind");
  if (!uuid.test(request) || !uuid.test(plan) || !["plateau", "interrupted"].includes(eventKind)) {
    finish(path, false, "invalid_argument");
  }
  const { data, error } = await supabase.rpc("api_record_rehab_plateau_and_return_referral", {
    p_facility_id: facilityId,
    p_encounter_id: id,
    p_plan_id: plan,
    p_event_kind: eventKind,
    p_note: field(form, "note"),
    p_target_specialty: field(form, "targetSpecialty"),
    p_reason_text: field(form, "reasonText"),
    p_request_id: request,
  });
  finish(path, !error && data?.ok === true, error?.message, "referral");
}
