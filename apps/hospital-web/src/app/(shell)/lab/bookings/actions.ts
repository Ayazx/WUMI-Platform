"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { publicErrorCode } from "@/lib/errors";
import { createServerSupabase } from "@/lib/supabase/server";

const path = "/lab/bookings";
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

export async function decideLabBooking(bookingId: string, decision: "confirm" | "decline" | "no_show", form: FormData) {
  if (!uuid.test(bookingId)) redirect(`${path}?err=invalid_argument`);
  const supabase = await createServerSupabase();
  const { error } = await supabase.rpc("api_lab_confirm_booking", {
    p_booking_id: bookingId, p_decision: decision,
    p_reason: decision === "decline" ? String(form.get("reason") ?? "") : null,
    p_request_id: String(form.get("request") ?? ""),
  });
  if (error) redirect(`${path}?err=${publicErrorCode(error.message)}`);
  revalidatePath(path);
  redirect(`${path}?saved=${decision}`);
}

export async function startAccessionFromBooking(bookingId: string, form: FormData) {
  if (!uuid.test(bookingId)) redirect(`${path}?err=invalid_argument`);
  const supabase = await createServerSupabase();
  const { error } = await supabase.rpc("api_lab_start_accession_from_booking", {
    p_booking_id: bookingId, p_request_id: String(form.get("request") ?? ""),
  });
  if (error) redirect(`${path}?err=${publicErrorCode(error.message)}`);
  revalidatePath(path);
  redirect(`${path}?saved=accession`);
}
