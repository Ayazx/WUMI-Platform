"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { publicErrorCode } from "@/lib/errors";
import { parseHoursForm } from "@/lib/practitioner-onboarding";
import { createServerSupabase } from "@/lib/supabase/server";

const UUID_RE = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

function fieldsOf(formData: FormData): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of formData.entries()) {
    if (typeof v === "string") out[k] = v;
  }
  return out;
}

export async function saveClinicAvailability(formData: FormData) {
  const fields = fieldsOf(formData);
  const practitionerId = (fields.practitionerId ?? "").trim();
  const organizationId = (fields.organizationId ?? "").trim();

  if (!UUID_RE.test(practitionerId) || !UUID_RE.test(organizationId)) {
    redirect("/schedule/availability?err=invalid_argument");
  }

  const parsed = parseHoursForm(fields, { allowAllClosed: true });
  if ("error" in parsed) {
    redirect(
      `/schedule/availability?practitioner=${encodeURIComponent(practitionerId)}&err=${encodeURIComponent(parsed.error)}`,
    );
  }

  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  for (const row of parsed.rows) {
    if (!row.open && !row.id) continue;
    const { error } = await supabase.rpc("api_upsert_availability_template", {
      p_practitioner_id: practitionerId,
      p_organization_id: organizationId,
      p_weekday: row.weekday,
      p_starts_at_local: row.starts,
      p_ends_at_local: row.ends,
      p_slot_minutes: row.slotMinutes,
      p_active: row.open,
      p_id: row.id,
    });
    if (error) {
      redirect(
        `/schedule/availability?practitioner=${encodeURIComponent(practitionerId)}&err=${encodeURIComponent(publicErrorCode(error.message))}`,
      );
    }
  }

  revalidatePath("/schedule");
  revalidatePath("/schedule/availability");
  revalidatePath("/patient/appointments");
  redirect(
    `/schedule/availability?practitioner=${encodeURIComponent(practitionerId)}&ok=${parsed.rows.some((r) => r.open) ? "saved" : "closed"}`,
  );
}
