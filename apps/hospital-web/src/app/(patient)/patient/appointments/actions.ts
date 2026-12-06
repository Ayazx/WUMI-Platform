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

export type PatientBookingState = {
  requestId: string;
  error: string | null;
  alternatives: AvailableSlot[];
};

const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const timestamp = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,6})?)?(?:Z|[+-]\d{2}:\d{2})$/;
const validTime = (value: unknown): value is string =>
  typeof value === "string" && timestamp.test(value) && Number.isFinite(Date.parse(value));

function readSlots(value: unknown): AvailableSlot[] {
  if (!Array.isArray(value)) return [];
  return value.filter((row): row is AvailableSlot =>
    row && typeof row === "object" &&
    validTime(row.start) && validTime(row.end) && Date.parse(row.end) > Date.parse(row.start) &&
    typeof row.start_local === "string" && typeof row.end_local === "string" &&
    typeof row.date === "string" && typeof row.timezone === "string" &&
    typeof row.slot_minutes === "number" && typeof row.taken === "boolean"
  );
}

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

  const slots = readSlots(data);
  return { slots, error: null };
}

export async function bookMyAppointment(
  _previous: PatientBookingState,
  formData: FormData,
): Promise<PatientBookingState> {
  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const patientId = String(formData.get("patientId") ?? "").trim();
  const practitionerId = String(formData.get("practitionerId") ?? "").trim();
  const organizationId = String(formData.get("organizationId") ?? "").trim();
  const requestId = String(formData.get("requestId") ?? "").trim();
  const moveAppointmentId = String(formData.get("moveAppointmentId") ?? "").trim();
  const slotValue = String(formData.get("slotWindow") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim() || null;

  const [startTime, endTime, unexpected] = slotValue.split("|");
  const isMove = moveAppointmentId.length > 0;
  const validSubject = isMove
    ? uuid.test(moveAppointmentId)
    : [patientId, practitionerId, organizationId].every((value) => uuid.test(value));
  if (!validSubject || !uuid.test(requestId) ||
      unexpected !== undefined || !validTime(startTime) || !validTime(endTime) ||
      Date.parse(endTime) <= Date.parse(startTime) || Array.from(description ?? "").length > 120) {
    return { requestId, error: "invalid_argument", alternatives: [] };
  }

  const slot = { p_start_time: startTime, p_end_time: endTime, p_request_id: requestId };
  const { data, error } = isMove
    ? await supabase.rpc("api_reschedule_patient_appointment", { ...slot, p_appointment_id: moveAppointmentId })
    : await supabase.rpc("api_book_patient_appointment", {
        ...slot,
        p_patient_id: patientId,
        p_practitioner_id: practitionerId,
        p_organization_id: organizationId,
        p_description: description,
      });
  const result = data as {
    booked?: boolean; rescheduled?: boolean; id?: string; reason?: string; alternatives?: unknown;
  } | null;
  const committed = isMove ? result?.rescheduled : result?.booked;
  if (error || committed !== true || !result || typeof result.id !== "string" || !uuid.test(result.id)) {
    return {
      requestId,
      error: publicErrorCode(error?.message ?? result?.reason ?? (isMove ? "appointment_change_unconfirmed" : "booking_unconfirmed")),
      alternatives: committed === false ? readSlots(result?.alternatives) : [],
    };
  }

  revalidatePath("/patient");
  revalidatePath("/patient/appointments");
  redirect(`/patient/appointments?${isMove ? "moved" : "receipt"}=${encodeURIComponent(result.id)}`);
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

  if (!uuid.test(appointmentId)) {
    redirect("/patient/appointments?err=invalid_argument");
  }

  const { data, error } = await supabase.rpc("api_cancel_appointment", {
    p_appointment_id: appointmentId,
    p_reason: reason,
  });

  const result = data as { cancelled?: boolean; id?: string; reason?: string } | null;
  if (error || result?.cancelled !== true || result.id !== appointmentId) {
    const code = publicErrorCode(error?.message ?? result?.reason ?? "appointment_change_unconfirmed");
    redirect(`/patient/appointments?err=${encodeURIComponent(code)}`);
  }

  revalidatePath("/patient");
  revalidatePath("/patient/appointments");
  redirect(`/patient/appointments?cancelled=${encodeURIComponent(appointmentId)}`);
}
