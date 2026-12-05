"use server";

import { publicErrorCode } from "@/lib/errors";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireFacilityOrRedirect } from "@/lib/action-helpers";
import { createServerSupabase } from "@/lib/supabase/server";

/** Runs a reception-desk appointment transition and reports the refusal reason. */
async function transition(
  rpc: "api_arrive_appointment" | "api_mark_noshow" | "api_cancel_appointment",
  formData: FormData,
) {
  const supabase = await createServerSupabase();
  await requireFacilityOrRedirect(supabase, "/queue");
  const id = String(formData.get("appointmentId") ?? "");
  const day = String(formData.get("date") ?? "");
  const daySuffix = /^\d{4}-\d{2}-\d{2}$/.test(day) ? `&date=${encodeURIComponent(day)}` : "";
  const args: Record<string, unknown> =
    rpc === "api_cancel_appointment"
      ? { p_appointment_id: id, p_reason: String(formData.get("reason") ?? "") || null }
      : { p_appointment_id: id };

  const { data, error } = await supabase.rpc(rpc, args);
  const result = (data ?? {}) as Record<string, unknown>;

  if (error) redirect(`/queue?err=${encodeURIComponent(publicErrorCode(error.message))}${daySuffix}`);

  // Each RPC reports success under its own verb; anything else is a refusal with a reason.
  const ok = Object.values(result).some((v) => v === true);
  if (!ok) {
    const reason = publicErrorCode(typeof result.reason === "string" ? result.reason : null);
    redirect(`/queue?err=${encodeURIComponent(reason)}${daySuffix}`);
  }

  revalidatePath("/queue");
  redirect(`/queue?ok=1${daySuffix}`);
}

export async function arriveAppointment(formData: FormData) {
  await transition("api_arrive_appointment", formData);
}

export async function markNoShow(formData: FormData) {
  await transition("api_mark_noshow", formData);
}

export async function cancelAppointment(formData: FormData) {
  await transition("api_cancel_appointment", formData);
}
