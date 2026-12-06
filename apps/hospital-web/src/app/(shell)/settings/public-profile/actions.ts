"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { publicErrorCode } from "@/lib/errors";
import { requireActiveFacility } from "@/lib/facility-context";
import { DAY_KEYS } from "@/lib/public-directory.mjs";
import { createServerSupabase } from "@/lib/supabase/server";

const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const back = (key: "ok" | "err", value: string, detail?: string | null) =>
  redirect(`/settings/public-profile?${key}=${encodeURIComponent(value)}${detail && /^[a-z_,]+$/.test(detail) ? `&missing=${detail}` : ""}`);
const lines = (v: string) => v.split("\n").map((s) => s.trim()).filter(Boolean);

/** Save the public profile for the active facility; the facility id never comes from the form. */
export async function saveFacilityProfile(formData: FormData) {
  const field = (k: string) => String(formData.get(k) ?? "").trim();
  const requestId = field("requestId");
  const baseVersion = Number(field("baseVersion"));
  if (!UUID.test(requestId) || !Number.isInteger(baseVersion) || baseVersion < 0) back("err", "invalid_argument");

  const supabase = await createServerSupabase();
  const facility = await requireActiveFacility(supabase);
  const hours = Object.fromEntries(DAY_KEYS.map((d) => [d, [1, 2]
    .map((n) => ({ open: field(`${d}_open_${n}`), close: field(`${d}_close_${n}`) }))
    .filter((s) => s.open && s.close)]));
  const lat = field("lat"), lng = field("lng");
  const payload: Record<string, unknown> = {
    description: field("description"),
    services: lines(field("services")),
    hours,
    address: { line1: field("line1"), area: field("area"), city: field("city"), province: field("province") },
    appointment_phone: field("appointmentPhone") || null,
    map_pin: lat && lng ? { lat: Number(lat), lng: Number(lng) } : null,
  };
  if (formData.has("slug")) payload.slug = field("slug");
  if (formData.has("departments")) payload.departments = lines(field("departments"));

  const { error } = await supabase.rpc("api_update_facility_public_profile", {
    p_facility_id: facility.organization_id, p_payload: payload, p_base_version: baseVersion, p_request_id: requestId,
  });
  if (error) back("err", publicErrorCode(error.message), error.message === "invalid_argument" ? error.details : null);
  revalidatePath("/settings/public-profile");
  back("ok", "saved");
}

export async function submitFacilityProfile(formData: FormData) {
  const requestId = String(formData.get("requestId") ?? "");
  if (!UUID.test(requestId)) back("err", "invalid_argument");
  const supabase = await createServerSupabase();
  const facility = await requireActiveFacility(supabase);
  const { error } = await supabase.rpc("api_submit_facility_for_publication", {
    p_facility_id: facility.organization_id, p_request_id: requestId,
  });
  if (error) back("err", publicErrorCode(error.message), error.message === "profile_incomplete" ? error.details : null);
  revalidatePath("/settings/public-profile");
  back("ok", "submitted");
}
