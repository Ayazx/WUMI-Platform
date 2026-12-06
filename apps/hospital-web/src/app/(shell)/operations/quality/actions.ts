"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { selectedFacility } from "@/lib/facility-context";
import { createServerSupabase } from "@/lib/supabase/server";

const path = "/operations/quality";

export async function upsertQualityIncident(formData: FormData) {
  const supabase = await createServerSupabase();
  const facility = await selectedFacility(supabase);
  if (!facility) redirect(`${path}?err=not_authorized`);

  const title = String(formData.get("title") ?? "").trim();
  const severity = String(formData.get("severity") ?? "moderate").trim();
  const rootCause = String(formData.get("rootCause") ?? "").trim();
  const status = String(formData.get("status") ?? "open").trim();
  const occurredAt = String(formData.get("occurredAt") ?? "").trim() || new Date().toISOString();
  const requestId = String(formData.get("requestId") ?? "").trim() || randomUUID();

  if (title.length < 3) redirect(`${path}?err=invalid_argument`);

  const { error } = await supabase.rpc("api_upsert_quality_incident", {
    p_facility_id: facility.id,
    p_title: title,
    p_severity: severity,
    p_root_cause: rootCause,
    p_occurred_at: occurredAt,
    p_status: status,
    p_request_id: requestId,
  });

  if (error) {
    redirect(`${path}?err=${encodeURIComponent(error.message || "save_failed")}`);
  }

  revalidatePath(path);
  redirect(`${path}?ok=incident_saved`);
}
