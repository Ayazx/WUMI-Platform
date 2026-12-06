"use server";

import { notFound, redirect } from "next/navigation";
import { requireFacilityOrRedirect } from "@/lib/action-helpers";
import { publicErrorCode } from "@/lib/errors";
import { createServerSupabase } from "@/lib/supabase/server";
import { ROOMING_FIELDS } from "./measurements";

const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

export async function recordRoomingVitals(formData: FormData) {
  const appointmentId = String(formData.get("appointmentId") ?? "");
  const patientId = String(formData.get("patientId") ?? "");
  const requestId = String(formData.get("requestId") ?? "");
  const facilityId = String(formData.get("facilityId") ?? "");
  if (!uuid.test(appointmentId)) notFound();
  const path = `/queue/rooming/${appointmentId}`;
  const supabase = await createServerSupabase();
  const facility = await requireFacilityOrRedirect(supabase, path);
  if (!uuid.test(patientId) || !uuid.test(requestId) || facilityId !== facility.organization_id) {
    redirect(`${path}?err=appointment_context_changed`);
  }
  if (formData.get("measuredNow") !== "1") {
    redirect(`${path}?err=invalid_rooming_time`);
  }

  const measurements: Record<string, number> = {};
  for (const field of ROOMING_FIELDS) {
    const raw = String(formData.get(field.key) ?? "").trim();
    if (!raw) continue;
    const value = Number(raw);
    if (!Number.isFinite(value) || raw.length > 12) {
      redirect(`${path}?err=invalid_rooming_measurements`);
    }
    measurements[field.key] = value;
  }

  const { data, error } = await supabase.rpc("api_record_appointment_rooming", {
    p_organization_id: facility.organization_id,
    p_appointment_id: appointmentId,
    p_patient_id: patientId,
    p_request_id: requestId,
    p_measurements: measurements,
    p_method: String(formData.get("method") ?? ""),
  });
  if (error || data?.saved !== true || typeof data.id !== "string" || !uuid.test(data.id)) {
    const code = publicErrorCode(error?.message ?? data?.reason ?? "appointment_change_unconfirmed");
    redirect(`${path}?err=${encodeURIComponent(code)}`);
  }
  redirect(`${path}?receipt=${data.id}`);
}
