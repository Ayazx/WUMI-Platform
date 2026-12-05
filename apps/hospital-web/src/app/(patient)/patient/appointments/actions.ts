"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { refusal, publicErrorCode } from "@/lib/errors";
import { createServerSupabase } from "@/lib/supabase/server";

export type AvailableSlot = {
  start: string;
  end: string;
  start_local: string;
  end_local: string;
  date: string;
  timezone: string;
  slot_minutes: number;
  taken: boolean;
};

export async function fetchAvailableSlotsAction(
  practitionerId: string,
  organizationId: string,
  date: string,
): Promise<{ slots: AvailableSlot[]; error: string | null }> {
  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { slots: [], error: refusal("not_authenticated") };
  }

  if (!practitionerId || !organizationId || !date) {
    return { slots: [], error: "Select a clinician, facility, and date." };
  }

  const { data, error } = await supabase.rpc("api_get_available_slots", {
    p_practitioner_id: practitionerId,
    p_organization_id: organizationId,
    p_date: date,
  });

  if (error) {
    return { slots: [], error: refusal(error.message) };
  }

  const slots = Array.isArray(data) ? (data as AvailableSlot[]) : [];
  return { slots, error: null };
}

export async function bookMyAppointment(formData: FormData) {
  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const patientId = String(formData.get("patientId") ?? "").trim();
  const practitionerId = String(formData.get("practitionerId") ?? "").trim();
  const organizationId = String(formData.get("organizationId") ?? "").trim();
  const slotValue = String(formData.get("slotWindow") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim() || null;

  const [startTime, endTime] = slotValue.split("|");
  if (!patientId || !practitionerId || !organizationId || !startTime || !endTime) {
    redirect("/patient/appointments?err=invalid_argument");
  }

  const { data, error } = await supabase.rpc("api_book_appointment", {
    p_patient_id: patientId,
    p_practitioner_id: practitionerId,
    p_organization_id: organizationId,
    p_start_time: startTime,
    p_end_time: endTime,
    p_is_overbook: false,
    p_overbook_reason: null,
    p_description: description,
  });

  if (error) {
    redirect(`/patient/appointments?err=${encodeURIComponent(publicErrorCode(error.message))}`);
  }

  const res = (data ?? null) as { booked?: boolean; reason?: string } | null;
  if (res && res.booked === false) {
    redirect(
      `/patient/appointments?err=${encodeURIComponent(publicErrorCode(res.reason ?? "slot_taken"))}`,
    );
  }

  revalidatePath("/patient");
  revalidatePath("/patient/appointments");
  redirect("/patient/appointments?ok=booked");
}

export async function cancelMyAppointment(formData: FormData) {
  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const appointmentId = String(formData.get("appointmentId") ?? "").trim();
  const reason =
    String(formData.get("reason") ?? "Cancelled by patient via portal").trim() ||
    null;

  if (!appointmentId) {
    redirect("/patient/appointments?err=invalid_argument");
  }

  const { error } = await supabase.rpc("api_cancel_appointment", {
    p_appointment_id: appointmentId,
    p_reason: reason,
  });

  if (error) {
    redirect(`/patient/appointments?err=${encodeURIComponent(publicErrorCode(error.message))}`);
  }

  revalidatePath("/patient");
  revalidatePath("/patient/appointments");
  redirect("/patient/appointments?ok=cancelled");
}
