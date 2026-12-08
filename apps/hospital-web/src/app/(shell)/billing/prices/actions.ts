"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { publicErrorCode } from "@/lib/errors";
import { requireFacilityOrRedirect } from "@/lib/action-helpers";
import { createServerSupabase } from "@/lib/supabase/server";

const PATH = "/billing/prices";

/** Adds a service, or edits one when the form carries its id. Retiring is an edit with active off. */
export async function saveServicePrice(form: FormData) {
  const supabase = await createServerSupabase();
  const facility = await requireFacilityOrRedirect(supabase, PATH);
  if (String(form.get("facilityId") ?? "") !== facility.organization_id) redirect(`${PATH}?err=facility_changed`);
  const id = String(form.get("id") ?? "") || null;
  const price = Number(String(form.get("price") ?? "").replace(/,/g, ""));
  const { error } = await supabase.rpc("api_save_service_price", {
    p_organization_id: facility.organization_id,
    p_id: id,
    p_code: String(form.get("code") ?? ""),
    p_display: String(form.get("display") ?? ""),
    p_category: String(form.get("category") ?? ""),
    p_unit_price: Number.isFinite(price) ? price : null,
    p_active: form.get("active") !== "off",
  });
  if (error) redirect(`${PATH}?err=${encodeURIComponent(publicErrorCode(error.message))}${id ? `&row=${id}` : ""}`);
  revalidatePath(PATH);
  redirect(`${PATH}?ok=${id ? (form.get("active") === "off" ? "retired" : "updated") : "added"}`);
}
