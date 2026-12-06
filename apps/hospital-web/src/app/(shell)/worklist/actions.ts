"use server";

import { publicErrorCode } from "@/lib/errors";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireFacilityOrRedirect } from "@/lib/action-helpers";
import { createServerSupabase } from "@/lib/supabase/server";

/** Cancels an open lab/diagnostic service request authored on an encounter. */
export async function cancelOrder(formData: FormData) {
  const serviceRequestId = String(formData.get("serviceRequestId") ?? "").trim();
  if (!serviceRequestId) {
    redirect("/worklist?err=invalid_argument");
  }

  const supabase = await createServerSupabase();
  const { error } = await supabase.rpc("api_cancel_service_request", {
    p_service_request_id: serviceRequestId,
  });
  if (error) {
    redirect(`/worklist?err=${encodeURIComponent(publicErrorCode(error.message))}`);
  }

  revalidatePath("/worklist");
  redirect("/worklist?ok=cancelled");
}

const VALID_REFERRAL_STATUSES = new Set([
  "accepted",
  "completed",
  "declined",
  "cancelled",
]);

/** Updates the status of an incoming or outgoing specialist clinical referral. */
export async function updateReferralStatus(formData: FormData) {
  const referralId = String(formData.get("referralId") ?? "").trim();
  const nextStatus = String(formData.get("status") ?? "").trim().toLowerCase();
  const responseNote = String(formData.get("responseNote") ?? "").trim() || null;

  if (!referralId || !VALID_REFERRAL_STATUSES.has(nextStatus)) {
    redirect("/worklist?err=invalid_argument");
  }

  const supabase = await createServerSupabase();
  const facility = await requireFacilityOrRedirect(supabase, "/worklist");

  const { error } = await supabase.rpc("api_update_referral_status", {
    p_referral_id: referralId,
    p_facility_id: facility.organization_id,
    p_status: nextStatus,
    p_response_note: responseNote,
  });

  if (error) {
    redirect(`/worklist?err=${encodeURIComponent(publicErrorCode(error.message))}`);
  }

  revalidatePath("/worklist");
  revalidatePath("/patient/records");
  revalidatePath("/patient/appointments");
  redirect(`/worklist?ok=referral_${nextStatus}`);
}


/** Records the sending clinician's disposition for the exact receiving response. */
export async function reviewReferralResponse(formData: FormData) {
  const supabase = await createServerSupabase();
  const facility = await requireFacilityOrRedirect(supabase, "/worklist");
  const { data, error } = await supabase.rpc("api_review_referral_response", {
    p_facility_id: facility.organization_id,
    p_referral_id: String(formData.get("referralId") ?? ""),
    p_response_at: String(formData.get("responseAt") ?? ""),
    p_disposition: String(formData.get("disposition") ?? ""),
  });
  if (error || data?.reviewed !== true) {
    redirect(`/worklist?err=${encodeURIComponent(publicErrorCode(error?.message ?? "result_not_confirmed"))}`);
  }
  revalidatePath("/worklist");
  redirect("/worklist?ok=referral_reviewed");
}
