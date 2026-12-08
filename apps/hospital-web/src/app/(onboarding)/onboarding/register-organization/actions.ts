"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createServerSupabase } from "@/lib/supabase/server";

const ALLOWED_FACILITY_TYPES = new Set(["clinic", "dental", "hospital", "lab", "pharmacy"]);
const ALLOWED_BOOKING_MODES = new Set(["appointments", "token", "both"]);

const back = (key: string, value: string) =>
  redirect(`/onboarding/register-organization?${key}=${encodeURIComponent(value)}`);

export async function submitOrganizationApplication(formData: FormData) {
  const supabase = await createServerSupabase();

  const orgName = String(formData.get("orgName") ?? "").trim();
  const legalRegNo = String(formData.get("legalRegNo") ?? "").trim();
  const facilityName = String(formData.get("facilityName") ?? "").trim();
  const facilityType = String(formData.get("facilityType") ?? "").trim();
  const city = String(formData.get("city") ?? "").trim();
  const bookingMode = String(formData.get("bookingMode") ?? "both").trim();
  const docLabel = String(formData.get("docLabel") ?? "").trim();

  if (!orgName || !legalRegNo || !facilityName || !city) {
    back("err", "invalid_argument");
  }
  if (!ALLOWED_FACILITY_TYPES.has(facilityType)) {
    back("err", "invalid_facility_type");
  }
  if (!ALLOWED_BOOKING_MODES.has(bookingMode)) {
    back("err", "invalid_argument");
  }

  const verificationDocs = docLabel ? [{ label: docLabel }] : [];

  const { error } = await supabase.rpc("api_submit_organization_application", {
    p_org_name: orgName,
    p_legal_registration_no: legalRegNo,
    p_facility_name: facilityName,
    p_facility_type: facilityType,
    p_city: city,
    p_booking_mode: bookingMode,
    p_verification_docs: verificationDocs,
  });

  if (error) back("err", error.message);

  revalidatePath("/onboarding/register-organization");
  revalidatePath("/platform");
  // A fresh nonce remounts the form empty, so a second submit cannot repeat the first application by accident.
  redirect(`/onboarding/register-organization?ok=submitted&n=${crypto.randomUUID().slice(0, 8)}`);
}
