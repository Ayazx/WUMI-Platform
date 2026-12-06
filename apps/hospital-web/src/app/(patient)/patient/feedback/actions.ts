"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { publicErrorCode } from "@/lib/errors";
import { createServerSupabase } from "@/lib/supabase/server";

const UUID_RE = /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i;

export async function submitPatientFeedback(formData: FormData) {
  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const facilityId = String(formData.get("facilityId") ?? "").trim();
  const rating = Number(formData.get("rating") ?? "0");
  const feedbackText = String(formData.get("feedbackText") ?? "").trim();
  const assistedSupport = formData.get("assistedSupport") === "on";
  const preferredLanguage = String(formData.get("preferredLanguage") ?? "en").trim() || "en";

  if (
    !UUID_RE.test(facilityId) ||
    !Number.isInteger(rating) ||
    rating < 1 ||
    rating > 5 ||
    feedbackText.length < 5 ||
    feedbackText.length > 2000
  ) {
    redirect("/patient/feedback?err=invalid_argument");
  }

  const { error } = await supabase.rpc("api_submit_patient_feedback", {
    p_facility_id: facilityId,
    p_rating: rating,
    p_feedback_text: feedbackText,
    p_assisted_support: assistedSupport,
    p_preferred_language: preferredLanguage,
    p_request_id: randomUUID(),
  });

  if (error) {
    redirect(`/patient/feedback?err=${encodeURIComponent(publicErrorCode(error.message))}`);
  }

  revalidatePath("/patient/feedback");
  redirect("/patient/feedback?ok=submitted");
}
