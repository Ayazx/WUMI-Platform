"use server";

import { redirect, notFound } from "next/navigation";
import { createServerSupabase } from "@/lib/supabase/server";

const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

export async function commitOnlineDentalSlot(facility: string, mode: "book" | "move", form: FormData) {
  if (!uuid.test(facility) || (mode !== "book" && mode !== "move")) notFound();
  const path = `/patient/appointments/self-service/${facility}/${mode}`;
  const date = String(form.get("date") ?? "");
  const appointment = mode === "move" ? String(form.get("appointment") ?? "") : null;
  if (appointment !== null && !uuid.test(appointment)) redirect(`${path}?failed=1`);
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.rpc("api_commit_online_dental_slot", {
    p_organization_id: facility, p_appointment_id: appointment,
    p_start: form.get("start"), p_end: form.get("end"),
    p_request_id: form.get("request"),
  });
  const receipt = data?.appointment_id ?? data?.id;
  if (!error && data?.ok === true && typeof receipt === "string" && uuid.test(receipt)) {
    redirect(`${path}?receipt=${receipt}`);
  }
  const query = new URLSearchParams({ failed: "1" });
  if (/^\d{4}-\d{2}-\d{2}$/.test(date)) query.set("date", date);
  if (appointment) query.set("appointment", appointment);
  redirect(`${path}?${query}`);
}

export async function cancelOnlineDentalVisit(facility: string, form: FormData) {
  if (!uuid.test(facility)) notFound();
  const path = `/patient/appointments/self-service/${facility}/cancel`;
  const id = String(form.get("appointment") ?? "");
  if (!uuid.test(id)) redirect(`${path}?failed=1`);
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.rpc("api_cancel_online_dental_appointment", {
    p_organization_id: facility, p_appointment_id: id,
  });
  redirect(`${path}?${!error && data?.ok ? `receipt=${id}` : "failed=1"}`);
}
