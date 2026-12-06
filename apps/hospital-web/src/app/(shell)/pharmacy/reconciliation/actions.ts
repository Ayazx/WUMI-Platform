"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireFacilityOrRedirect } from "@/lib/action-helpers";
import { createServerSupabase } from "@/lib/supabase/server";
import { pharmacyErrorCode } from "@/components/pharmacy/copy";

const path = "/pharmacy/reconciliation";

export async function assignPrescriptionOwner(expectedFacility: string, form: FormData) {
  const supabase = await createServerSupabase();
  const facility = await requireFacilityOrRedirect(supabase, path);
  if (facility.id !== expectedFacility) redirect(`${path}?err=facility_changed`);

  const field = (key: string) => String(form.get(key) ?? "").trim();
  const { data, error } = await supabase.rpc("api_assign_prescription_owner", {
    p_facility_id: facility.id, p_medication_request_id: field("prescription"), p_owner_uid: field("owner"),
    p_request_id: field("request"), p_note: field("note") || null,
  });
  if (error || data?.ok !== true) redirect(`${path}?err=${pharmacyErrorCode(error?.message)}`);
  revalidatePath(path);
  redirect(`${path}?saved=assign`);
}
