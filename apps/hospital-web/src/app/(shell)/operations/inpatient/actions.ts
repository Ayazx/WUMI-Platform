"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createServerSupabase } from "@/lib/supabase/server";
import { selectedFacility } from "@/lib/facility-context";

const path = "/operations/inpatient";
const operationMessages = new Set([
  "not_authorized", "invalid_argument", "facility_frozen", "rate_limited", "conflict",
  "idempotency_conflict", "inpatient_bed_exists", "inpatient_bed_occupied",
  "inpatient_bed_unavailable", "inpatient_stay_exists", "inpatient_source_closed", "inpatient_transfer_unavailable",
  "inpatient_discharge_note_required", "inpatient_link_is_immutable", "inpatient_discharge_requirements_pending",
]);

function refuse(error: string): never {
  const code = operationMessages.has(error) ? error : "unavailable";
  redirect(`${path}?err=${encodeURIComponent(code)}`);
}

function formText(form: FormData, key: string) {
  const value = form.get(key);
  return typeof value === "string" ? value.trim() : "";
}

async function inpatientClient() {
  const supabase = await createServerSupabase();
  const facility = await selectedFacility(supabase);
  if (!facility) refuse("not_authorized");
  return { supabase, id: facility.id };
}

export async function setBed(form: FormData) {
  const { supabase, id } = await inpatientClient();
  const change = formText(form, "change");
  if (!["create", "enable", "disable"].includes(change)) refuse("invalid_argument");
  const bed = formText(form, "bedId") || null;
  if ((change === "create") !== (bed === null)) refuse("invalid_argument");

  const { error } = await supabase.rpc("api_inpatient_bed_set", {
    p_facility_id: id,
    p_bed_id: bed,
    p_ward: formText(form, "ward") || null,
    p_label: formText(form, "label") || null,
    p_enabled: change !== "disable",
    p_expected_enabled: change === "create" ? null : change === "disable",
  });
  if (error) refuse(error.message);
  revalidatePath(path);
  redirect(`${path}?ok=bed`);
}

export async function applyTransition(form: FormData) {
  const { supabase, id } = await inpatientClient();
  const operation = formText(form, "operation");
  if (!["admit", "transfer", "discharge"].includes(operation)) refuse("invalid_argument");
  const selectedVersion = formText(form, "version");
  const version = selectedVersion.length ? Number(selectedVersion) : null;
  if (version !== null && (!Number.isInteger(version) || version < 1)) refuse("invalid_argument");

  const { error } = await supabase.rpc("api_apply_inpatient_transition", {
    p_facility_id: id,
    p_operation: operation,
    p_request_id: formText(form, "requestId"),
    p_source_encounter_id: formText(form, "sourceEncounter") || null,
    p_stay_id: formText(form, "stayId") || null,
    p_bed_id: formText(form, "destinationBed") || null,
    p_expected_version: version,
    p_confirmed: form.get("confirm") === "on",
  });
  if (error) refuse(error.message);
  revalidatePath(path);
  redirect(`${path}?ok=${operation}`);
}
