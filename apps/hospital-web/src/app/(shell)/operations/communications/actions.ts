"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createServerSupabase } from "@/lib/supabase/server";
import { selectedFacility } from "@/lib/facility-context";
import { validateFollowUpTask, validateHandoffResolution } from "@/lib/comms-handoff";

const path = "/operations/communications";
const allowedErrors = new Set([
  "not_authorized",
  "invalid_argument",
  "note_required",
  "conflict",
  "idempotency_conflict",
  "handoff_already_resolved",
  "rate_limited",
]);

function refuse(error: string): never {
  const code = allowedErrors.has(error) ? error : "unavailable";
  redirect(`${path}?err=${encodeURIComponent(code)}`);
}

function formText(form: FormData, key: string) {
  const v = form.get(key);
  return typeof v === "string" ? v.trim() : "";
}

async function commsClient() {
  const supabase = await createServerSupabase();
  const facility = await selectedFacility(supabase);
  if (!facility) refuse("not_authorized");
  return { supabase, facilityId: facility.id };
}

export async function resolveHandoff(form: FormData) {
  const { supabase, facilityId } = await commsClient();
  const handoffId = formText(form, "handoffId");
  const action = formText(form, "action");
  const note = formText(form, "note");
  const version = Number(formText(form, "version"));

  const check = validateHandoffResolution(action, note, version);
  if (!handoffId || !check.valid) refuse(check.reason ?? "invalid_argument");

  const { error } = await supabase.rpc("api_resolve_comms_handoff", {
    p_facility_id: facilityId,
    p_handoff_id: handoffId,
    p_action: action,
    p_note: note,
    p_expected_version: version,
  });
  if (error) refuse(error.message);

  revalidatePath(path);
  redirect(`${path}?ok=handoff`);
}

export async function createFollowUp(form: FormData) {
  const { supabase, facilityId } = await commsClient();
  const sourceType = formText(form, "sourceType");
  const title = formText(form, "title");
  const dueAt = formText(form, "dueAt");
  const requestId = formText(form, "requestId") || crypto.randomUUID();

  const check = validateFollowUpTask({ sourceType, title, dueAt });
  if (!check.valid) refuse(check.reason ?? "invalid_argument");

  const { error } = await supabase.rpc("api_create_operational_follow_up", {
    p_facility_id: facilityId,
    p_source_type: sourceType,
    p_source_id: null,
    p_title: title,
    // shortcut: datetime-local carries no zone; read it as Pakistan wall time (+05:00, no DST) like MAR (Matrix D143).
    p_due_at: new Date(`${dueAt.slice(0, 16)}:00+05:00`).toISOString(),
    p_request_id: requestId,
  });
  if (error) refuse(error.message);

  revalidatePath(path);
  redirect(`${path}?ok=task_created`);
}

export async function completeFollowUp(form: FormData) {
  const { supabase, facilityId } = await commsClient();
  const taskId = formText(form, "taskId");
  const status = formText(form, "status");
  const closureNote = formText(form, "closureNote");

  if (!taskId || !["completed", "escalated", "cancelled"].includes(status) || closureNote.length < 5) {
    refuse("invalid_argument");
  }

  const { error } = await supabase.rpc("api_complete_operational_follow_up", {
    p_facility_id: facilityId,
    p_task_id: taskId,
    p_status: status,
    p_closure_note: closureNote,
  });
  if (error) refuse(error.message);

  revalidatePath(path);
  redirect(`${path}?ok=task_closed`);
}
