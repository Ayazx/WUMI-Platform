"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { publicErrorCode } from "@/lib/errors";
import { createServerSupabase } from "@/lib/supabase/server";
import { parseBookingForm } from "./lab-booking.mjs";

const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const slug = /^[a-z0-9-]{3,80}$/;

export async function bookLabVisit(form: FormData) {
  const field = (key: string) => String(form.get(key) ?? "").trim();
  const order = field("service_request_id");
  const lab = field("lab_slug");
  const back = `/patient/lab-tests/book?${new URLSearchParams({
    ...(uuid.test(order) ? { order } : {}), ...(slug.test(lab) ? { lab } : {}),
  })}`;
  const offerings = form.getAll("offering_id").map(String).filter((id) => uuid.test(id));
  if (!uuid.test(field("patient_id")) || !uuid.test(field("facility_id")) || !uuid.test(field("request"))) {
    redirect(`${back}&err=invalid_argument`);
  }
  const parsed = parseBookingForm(Object.fromEntries(form.entries()));
  if (!parsed.ok) redirect(`${back}&err=${parsed.code}`);

  const supabase = await createServerSupabase();
  const { data, error } = await supabase.rpc("api_book_lab_visit", {
    p_patient_id: field("patient_id"),
    p_facility_id: field("facility_id"),
    p_offering_ids: offerings.length ? offerings : null,
    p_service_request_id: uuid.test(order) ? order : null,
    p_mode: parsed.mode,
    p_slot_start: parsed.slotStart,
    p_address: parsed.address,
    p_request_id: field("request"),
  });
  const bookingId = (data as { booking_id?: string } | null)?.booking_id;
  if (error || !bookingId || !uuid.test(bookingId)) redirect(`${back}&err=${publicErrorCode(error?.message ?? "booking_unconfirmed")}`);
  revalidatePath("/patient/lab-tests");
  redirect(`/patient/lab-tests/${bookingId}?ok=booked`);
}

export async function cancelLabBooking(bookingId: string, form: FormData) {
  if (!uuid.test(bookingId)) redirect("/patient/lab-tests?err=invalid_argument");
  const supabase = await createServerSupabase();
  const { error } = await supabase.rpc("api_cancel_lab_booking", {
    p_booking_id: bookingId,
    p_reason: String(form.get("reason") ?? "other"),
    p_request_id: String(form.get("request") ?? ""),
  });
  if (error) redirect(`/patient/lab-tests/${bookingId}?err=${publicErrorCode(error.message)}`);
  revalidatePath("/patient/lab-tests");
  redirect(`/patient/lab-tests/${bookingId}?ok=cancelled`);
}
