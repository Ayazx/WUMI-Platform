"use server";

import { revalidatePath } from "next/cache";
import type { CareMessageActionResult } from "@/components/care-messages-thread";
import { loadPatientProfile } from "@/components/patient/patient-data";
import { refusal } from "@/lib/errors";
import { createServerSupabase } from "@/lib/supabase/server";

const CARE_MESSAGE_CATEGORIES = new Set([
  "general",
  "follow_up",
  "lab_question",
  "medication",
  "appointment",
]);

/** Sends a care message from the authenticated patient to a linked clinic. */
export async function sendPatientCareMessage(
  facilityId: string,
  formData: FormData,
): Promise<CareMessageActionResult> {
  const supabase = await createServerSupabase();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user?.id) {
    return { ok: false, error: refusal("not_authenticated") };
  }

  const { patient } = await loadPatientProfile(supabase, user.id);
  if (!patient?.id) {
    return { ok: false, error: refusal("not_authorized") };
  }

  const targetFacilityId = facilityId.trim();
  const body = String(formData.get("body") ?? "").trim();
  const rawCategory = String(formData.get("category") ?? "general")
    .trim()
    .toLowerCase();
  const category = CARE_MESSAGE_CATEGORIES.has(rawCategory)
    ? rawCategory
    : "general";
  const replyToId = String(formData.get("replyToId") ?? "").trim() || null;

  if (!targetFacilityId || body.length < 2 || body.length > 2000) {
    return { ok: false, error: refusal("invalid_argument") };
  }

  const { error } = await supabase.rpc("api_send_care_message", {
    p_patient_id: patient.id,
    p_facility_id: targetFacilityId,
    p_body: body,
    p_category: category,
    p_reply_to_id: replyToId,
  });

  if (error) {
    return { ok: false, error: refusal(error.message) };
  }

  revalidatePath("/patient/messages");
  revalidatePath(`/patients/${patient.id}`);
  return { ok: true };
}

/** Marks incoming clinic care messages as read by the authenticated patient. */
export async function markPatientMessagesRead(facilityId: string): Promise<void> {
  const targetFacilityId = facilityId.trim();
  if (!targetFacilityId) return;

  const supabase = await createServerSupabase();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user?.id) return;

  const { patient } = await loadPatientProfile(supabase, user.id);
  if (!patient?.id) return;

  const { error } = await supabase.rpc("api_mark_care_messages_read", {
    p_patient_id: patient.id,
    p_facility_id: targetFacilityId,
  });

  if (!error) {
    revalidatePath("/patient/messages");
    revalidatePath(`/patients/${patient.id}`);
  }
}
