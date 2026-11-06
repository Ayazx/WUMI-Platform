"use server";

import { redirect } from "next/navigation";
import { createServerSupabase } from "@/lib/supabase/server";

/** Books a slot and bounces back to the schedule with the refusal reason, if any. */
export async function bookAppointment(formData: FormData) {
  const supabase = await createServerSupabase();
  const day = String(formData.get("date") ?? "");

  const { data, error } = await supabase.rpc("api_book_appointment", {
    p_patient_id: String(formData.get("patientId") ?? ""),
    p_practitioner_id: String(formData.get("practitionerId") ?? ""),
    p_organization_id: String(formData.get("organizationId") ?? ""),
    p_start_time: String(formData.get("start") ?? ""),
    p_end_time: String(formData.get("end") ?? ""),
    p_description: String(formData.get("description") ?? "") || null,
  });

  const result = (data ?? {}) as { booked?: boolean; reason?: string; detail?: string };
  if (error || !result.booked) {
    const reason = error?.message ?? [result.reason, result.detail].filter(Boolean).join(": ");
    redirect(`/schedule?date=${day}&err=${encodeURIComponent(reason || "booking_failed")}`);
  }

  redirect("/queue?ok=booked");
}
