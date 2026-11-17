"use server";

import { redirect } from "next/navigation";
import { requireActiveFacility } from "@/lib/facility-context";
import { createServerSupabase } from "@/lib/supabase/server";

/** Books a slot and bounces back to the schedule with the refusal reason, if any. */
export async function bookAppointment(formData: FormData) {
  const supabase = await createServerSupabase();
  const facility = await requireActiveFacility(supabase);
  const day = String(formData.get("date") ?? "");

  const { data, error } = await supabase.rpc("api_book_appointment", {
    p_patient_id: String(formData.get("patientId") ?? ""),
    p_practitioner_id: String(formData.get("practitionerId") ?? ""),
    p_organization_id: facility.organization_id,
    p_start_time: String(formData.get("start") ?? ""),
    p_end_time: String(formData.get("end") ?? ""),
    p_description: String(formData.get("description") ?? "") || null,
  });

  type Alternative = { start: string; end: string; start_local: string; end_local: string };
  const result = (data ?? {}) as {
    booked?: boolean;
    reason?: string;
    detail?: string;
    alternatives?: Alternative[];
  };
  if (error || !result.booked) {
    const reason = error?.message ?? [result.reason, result.detail].filter(Boolean).join(": ");
    // Carry the search context back with the refusal. Without `q` the returning page has no
    // patient to book, so it hid the alternatives card that existed precisely to recover this click.
    const q = String(formData.get("q") ?? "");
    const practitionerId = String(formData.get("practitionerId") ?? "");
    const params = new URLSearchParams({ date: day, err: reason || "booking_failed" });
    if (q) params.set("q", q);
    if (practitionerId) params.set("practitioner", practitionerId);
    // `alternatives` is the SAME recovery payload the availability engine produced on the
    // server (migration …0172). Carry it to the desk so a loser can pick one without
    // re-searching; nothing is reserved here, the retry still goes through the RPC.
    if (result.reason === "slot_taken") {
      const alternatives = (result.alternatives ?? []).map(
        ({ start, end, start_local, end_local }) => ({ start, end, start_local, end_local }),
      );
      if (alternatives.length) params.set("alts", JSON.stringify(alternatives));
    }
    redirect(`/schedule?${params.toString()}`);
  }

  redirect("/queue?ok=booked");
}
