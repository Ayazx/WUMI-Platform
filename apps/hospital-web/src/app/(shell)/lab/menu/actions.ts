"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireFacilityOrRedirect } from "@/lib/action-helpers";
import { publicErrorCode } from "@/lib/errors";
import { createServerSupabase } from "@/lib/supabase/server";
import { areasPayload, offeringPayload } from "./lab-menu.mjs";

const path = "/lab/menu";

export async function saveLabOffering(expectedFacility: string, form: FormData) {
  const supabase = await createServerSupabase();
  const facility = await requireFacilityOrRedirect(supabase, path);
  if (facility.id !== expectedFacility) redirect(`${path}?err=facility_changed`);
  const parsed = offeringPayload(Object.fromEntries(form.entries()));
  if (parsed.error !== undefined) redirect(`${path}?err=${parsed.error}`);
  const version = Number(form.get("version") ?? 0);
  const { error } = await supabase.rpc("api_upsert_lab_offering", {
    p_facility_id: facility.id, p_payload: parsed.payload, p_base_version: Number.isInteger(version) ? version : 0,
    p_request_id: String(form.get("request") ?? ""),
  });
  if (error) redirect(`${path}?err=${publicErrorCode(error.message)}`);
  revalidatePath(path);
  redirect(`${path}?saved=offering`);
}

export async function saveHomeCollectionAreas(expectedFacility: string, form: FormData) {
  const supabase = await createServerSupabase();
  const facility = await requireFacilityOrRedirect(supabase, path);
  if (facility.id !== expectedFacility) redirect(`${path}?err=facility_changed`);
  const rows = [0, 1, 2, 3, 4].map((i) => ({
    city: form.get(`city_${i}`), areas: form.get(`areas_${i}`), fee: form.get(`fee_${i}`), hours: form.get(`hours_${i}`),
  }));
  const parsed = areasPayload(rows);
  if (parsed.error !== undefined) redirect(`${path}?err=${parsed.error}`);
  const { error } = await supabase.rpc("api_set_lab_home_collection_areas", {
    p_facility_id: facility.id, p_areas: parsed.areas, p_request_id: String(form.get("request") ?? ""),
  });
  if (error) redirect(`${path}?err=${publicErrorCode(error.message)}`);
  revalidatePath(path);
  redirect(`${path}?saved=areas`);
}
