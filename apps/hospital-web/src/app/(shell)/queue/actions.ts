"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireFacilityOrRedirect } from "@/lib/action-helpers";
import { publicErrorCode } from "@/lib/errors";
import { createServerSupabase } from "@/lib/supabase/server";

type Transition = "arrive" | "cancel" | "no_show";

const resultKey = { arrive: "arrived", cancel: "cancelled", no_show: "marked" } as const;
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

function fields(formData: FormData, allowReception = false) {
  const day = String(formData.get("date") ?? "");
  const back = allowReception && formData.get("back") === "/reception" ? "/reception" : "/queue";
  const daySuffix = back === "/queue" && /^\d{4}-\d{2}-\d{2}$/.test(day)
    ? `&date=${encodeURIComponent(day)}` : "";
  return {
    back, daySuffix,
    appointmentId: String(formData.get("appointmentId") ?? ""),
    patientId: String(formData.get("patientId") ?? ""),
    facilityId: String(formData.get("facilityId") ?? ""),
  };
}

async function transition(action: Transition, formData: FormData) {
  const { back, daySuffix, appointmentId, patientId, facilityId } = fields(formData, action === "arrive");
  const supabase = await createServerSupabase();
  const facility = await requireFacilityOrRedirect(supabase, back);

  if (facility.organization_id !== facilityId || !uuid.test(appointmentId) || !uuid.test(patientId)) {
    redirect(`${back}?err=appointment_context_changed${daySuffix}`);
  }
  const { data, error } = await supabase.rpc("api_transition_reception_appointment", {
    p_organization_id: facility.organization_id,
    p_appointment_id: appointmentId,
    p_patient_id: patientId,
    p_transition: action,
    p_identity_confirmed: formData.get("identityConfirmed") === "1",
    p_reason: String(formData.get("reason") ?? "").trim() || null,
  });
  if (error || data?.[resultKey[action]] !== true || data.id !== appointmentId) {
    const reason = publicErrorCode(error?.message ?? data?.reason ?? "appointment_change_unconfirmed");
    redirect(`${back}?err=${encodeURIComponent(reason)}${daySuffix}`);
  }

  revalidatePath("/queue");
  if (back === "/reception") revalidatePath(back);
  redirect(`${back}?ok=${action === "arrive" ? "arrived" : "1"}${daySuffix}`);
}

export async function arriveAppointment(formData: FormData) {
  await transition("arrive", formData);
}

export async function markNoShow(formData: FormData) {
  await transition("no_show", formData);
}

export async function cancelAppointment(formData: FormData) {
  await transition("cancel", formData);
}

export async function openArrivedConsultation(formData: FormData) {
  const { daySuffix, appointmentId, patientId, facilityId } = fields(formData);
  const supabase = await createServerSupabase();
  const facility = await requireFacilityOrRedirect(supabase, "/queue");
  if (facility.organization_id !== facilityId || !uuid.test(appointmentId) || !uuid.test(patientId)) {
    redirect(`/queue?err=appointment_context_changed${daySuffix}`);
  }

  const { data, error } = await supabase.rpc("api_open_arrived_consultation", {
    p_organization_id: facility.organization_id,
    p_appointment_id: appointmentId,
    p_patient_id: patientId,
  });
  if (error || data?.opened !== true || typeof data.encounter_id !== "string" || !uuid.test(data.encounter_id)) {
    const reason = publicErrorCode(error?.message ?? data?.reason ?? "appointment_change_unconfirmed");
    redirect(`/queue?err=${encodeURIComponent(reason)}${daySuffix}`);
  }
  redirect(`/patients/${patientId}?visit=${data.encounter_id}`);
}
