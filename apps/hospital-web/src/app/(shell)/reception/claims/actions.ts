"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireFacilityOrRedirect } from "@/lib/action-helpers";
import { publicErrorCode } from "@/lib/errors";
import { createServerSupabase } from "@/lib/supabase/server";

const DOCUMENTS = new Set(["cnic_original", "b_form", "passport"]);

/** Reception links a patient's account to their record after checking an original ID in person. */
export async function completeInPersonClaim(formData: FormData) {
  const supabase = await createServerSupabase();
  const facility = await requireFacilityOrRedirect(supabase, "/reception/claims");
  const claimAssistId = String(formData.get("claimAssistId") ?? "");
  const requestId = String(formData.get("requestId") ?? "");
  const documents = formData.getAll("documentsSeen").map(String).filter((d) => DOCUMENTS.has(d));
  const photoMatch = formData.get("photoMatch") === "yes";

  if (!documents.length || !photoMatch) redirect("/reception/claims?err=evidence_required");

  const { error } = await supabase.rpc("api_complete_in_person_claim", {
    p_claim_assist_id: claimAssistId,
    p_facility_id: facility.organization_id,
    p_evidence: { documents_seen: documents, photo_match: true },
    p_request_id: /^[0-9a-f-]{36}$/i.test(requestId) ? requestId : crypto.randomUUID(),
  });
  if (error) redirect(`/reception/claims?err=${encodeURIComponent(publicErrorCode(error.message))}`);
  revalidatePath("/reception/claims");
  redirect("/reception/claims?ok=linked");
}
