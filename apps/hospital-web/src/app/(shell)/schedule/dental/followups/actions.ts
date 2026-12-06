"use server";

import { redirect } from "next/navigation";
import { selectedFacility } from "@/lib/facility-context";
import { createServerSupabase } from "@/lib/supabase/server";

const path = "/schedule/dental/followups";

export async function completeDentalFollowup(form: FormData) {
  const supabase = await createServerSupabase();
  const facility = await selectedFacility(supabase);
  if (!facility || form.get("facility") !== facility.organization_id) redirect(`${path}?result=error`);

  const { data, error } = await supabase.rpc("api_complete_dental_followup", {
    p_organization_id: facility.organization_id,
    p_appointment_id: form.get("appointment"),
    p_kind: form.get("kind"),
    p_disposition: form.get("disposition"),
  });
  redirect(`${path}?result=${!error && data === true ? "closed" : "error"}`);
}
