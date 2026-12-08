"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createServerSupabase } from "@/lib/supabase/server";

const back = (key: string, value: string) =>
  redirect(`/platform?${key}=${encodeURIComponent(value)}`);

export async function reviewOrganizationApplication(formData: FormData) {
  const supabase = await createServerSupabase();

  const organizationId = String(formData.get("organizationId") ?? "").trim();
  const decision = String(formData.get("decision") ?? "").trim();
  const reason = String(formData.get("reason") ?? "").trim();

  if (!organizationId || (decision !== "approve" && decision !== "reject")) {
    back("err", "invalid_decision");
  }
  if (decision === "reject" && !reason) {
    back("err", "rejection_reason_required");
  }

  const { error } = await supabase.rpc("api_review_organization_application", {
    p_organization_id: organizationId,
    p_decision: decision,
    p_reason: reason || null,
  });

  if (error) back("err", error.message);

  revalidatePath("/platform");
  revalidatePath("/onboarding/register-organization");
  back("ok", decision === "approve" ? "approved" : "rejected");
}

export async function addOrganizationFacility(formData: FormData) {
  const supabase = await createServerSupabase();
  const field = (k: string) => String(formData.get(k) ?? "").trim();
  const { error } = await supabase.rpc("api_add_organization_facility", {
    p_organization_id: field("organizationId"),
    p_facility_name: field("facilityName"),
    p_facility_type: field("facilityType"),
    p_city: field("city") || null,
    p_booking_mode: field("bookingMode") || "appointments",
    p_reason: field("reason"),
  });
  if (error) back("err", error.message);
  revalidatePath("/platform");
  back("ok", "facility_added");
}

/** Time-limited, audited support access to one facility (authz.super_admin_access); it closes by itself. */
export async function grantSupportAccess(formData: FormData) {
  const supabase = await createServerSupabase();
  const field = (k: string) => String(formData.get(k) ?? "").trim();
  const { error } = await supabase.rpc("api_grant_super_admin_access", {
    p_organization_id: field("facilityId"),
    p_reason: field("reason"),
    p_ticket_ref: field("ticketRef"),
    p_ttl_minutes: Number(field("minutes")) || 60,
  });
  if (error) back("err", error.message);
  back("ok", "support_access");
}
