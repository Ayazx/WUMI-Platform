"use server";

import { redirect } from "next/navigation";
import { createServerSupabase } from "@/lib/supabase/server";

const path = "/patient/appointments/whatsapp";

export async function setDentalWhatsAppPreference(form: FormData) {
  const choice = form.get("choice");
  if (choice !== "opt-in" && choice !== "opt-out") redirect(`${path}?result=error`);
  const supabase = await createServerSupabase();

  const { data, error } = await supabase.rpc("api_set_my_dental_whatsapp_preference", {
    p_organization_id: form.get("organization"),
    p_patient_id: form.get("patient"),
    p_opt_in: choice === "opt-in",
  });
  redirect(`${path}?result=${!error && data === true ? "saved" : "error"}`);
}
