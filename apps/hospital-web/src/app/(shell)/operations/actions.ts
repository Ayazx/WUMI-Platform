"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireFacilityOrRedirect } from "@/lib/action-helpers";
import { createServerSupabase } from "@/lib/supabase/server";

/** Every path here lands back on /operations with the RPC's own code, never a bare "error". */
const back = (key: string, value: string, hash = "") =>
  redirect(`/operations?${key}=${encodeURIComponent(value)}${hash}`);

export async function setFreeze(formData: FormData) {
  const supabase = await createServerSupabase();
  const facility = await requireFacilityOrRedirect(supabase, "/operations");
  const frozen = String(formData.get("frozen") ?? "") === "true";
  const reason = String(formData.get("reason") ?? "").trim();

  const { error } = await supabase.rpc("api_set_facility_freeze", {
    p_organization_id: facility.organization_id,
    p_frozen: frozen,
    p_reason: reason,
  });
  if (error) back("err", error.message);

  revalidatePath("/operations");
  revalidatePath("/dashboard");
  back("ok", frozen ? "frozen" : "unfrozen");
}

export async function logIncident(formData: FormData) {
  const supabase = await createServerSupabase();
  const facility = await requireFacilityOrRedirect(supabase, "/operations");
  const severity = String(formData.get("severity") ?? "");
  const title = String(formData.get("title") ?? "").trim();

  const { error } = await supabase.rpc("api_log_incident", {
    p_organization_id: facility.organization_id,
    p_severity: severity,
    p_title: title,
  });
  if (error) back("err", error.message);

  revalidatePath("/operations");
  revalidatePath("/dashboard");
  back("ok", "logged");
}

export async function acknowledgeIncident(formData: FormData) {
  const supabase = await createServerSupabase();
  await requireFacilityOrRedirect(supabase, "/operations");
  const { error } = await supabase.rpc("api_acknowledge_incident", {
    p_incident_id: String(formData.get("incidentId") ?? ""),
  });
  if (error) back("err", error.message);

  revalidatePath("/operations");
  back("ok", "acknowledged");
}

export async function resolveIncident(formData: FormData) {
  const supabase = await createServerSupabase();
  await requireFacilityOrRedirect(supabase, "/operations");
  const { error } = await supabase.rpc("api_resolve_incident", {
    p_incident_id: String(formData.get("incidentId") ?? ""),
    p_summary: String(formData.get("summary") ?? "").trim(),
  });
  if (error) back("err", error.message);

  revalidatePath("/operations");
  revalidatePath("/dashboard");
  back("ok", "resolved");
}

const VALID_BG_OUTCOMES = new Set([
  "justified",
  "unjustified",
  "needs_follow_up",
]);

export async function reviewBreakGlass(formData: FormData) {
  const supabase = await createServerSupabase();
  const facility = await requireFacilityOrRedirect(supabase, "/operations");
  const grantId = String(formData.get("grantId") ?? "").trim();
  const outcome = String(formData.get("outcome") ?? "").trim();
  const note = String(formData.get("note") ?? "").trim();

  if (!grantId) back("err", "invalid_argument", "#break-glass-queue");
  if (!VALID_BG_OUTCOMES.has(outcome)) {
    back("err", "invalid_outcome", "#break-glass-queue");
  }
  if (note.length < 10) {
    back("err", "note_required", "#break-glass-queue");
  }

  const { error } = await supabase.rpc("api_review_break_glass", {
    p_grant_id: grantId,
    p_facility_id: facility.organization_id,
    p_outcome: outcome,
    p_note: note,
  });
  if (error) back("err", error.message, "#break-glass-queue");

  revalidatePath("/operations");
  revalidatePath("/dashboard");
  back("ok", "bg_reviewed", "#break-glass-queue");
}
