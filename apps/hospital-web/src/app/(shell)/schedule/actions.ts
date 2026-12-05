"use server";

import { publicErrorCode } from "@/lib/errors";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { requireFacilityOrRedirect } from "@/lib/action-helpers";
import { normalizeCardInput } from "@/lib/card-input";
import { createServerSupabase } from "@/lib/supabase/server";

import { SCHEDULE_PATIENT_COOKIE, findSchedulePatient, readSchedulePatient } from "@/lib/schedule-selection";
import { sealSelection } from "@/lib/selection-cookie";
import { authCookieOptions } from "@/lib/auth/session";

/**
 * POST Server Action for schedule patient lookup so raw CNICs and card tokens
 * never appear in `/schedule?q=...` URLs (S-07 / OBS-02).
 */
export async function lookupSchedulePatient(formData: FormData) {
  const supabase = await createServerSupabase();
  const facility = await requireFacilityOrRedirect(supabase, "/schedule");

  const q = normalizeCardInput(String(formData.get("q") ?? ""));
  const date = String(formData.get("date") ?? "").trim();
  const practitioner = String(formData.get("practitioner") ?? "").trim();

  const params = new URLSearchParams();
  if (date) params.set("date", date);
  if (practitioner) params.set("practitioner", practitioner);

  const store = await cookies();

  if (!q) {
    store.delete(SCHEDULE_PATIENT_COOKIE);
    const qs = params.toString();
    redirect(qs ? `/schedule?${qs}` : "/schedule");
  }

  const { data: found, error } = await findSchedulePatient(supabase, q);

  if (error) {
    store.delete(SCHEDULE_PATIENT_COOKIE);
    params.set("err", publicErrorCode(error.message));
    redirect(`/schedule?${params.toString()}`);
  }

  const p = found as {
    found?: boolean;
    patient_id?: string;
    app_id?: string;
    given_name?: string;
    family_name?: string;
    gender?: string;
    birth_date?: string;
  } | null;

  if (!p?.found || !p.patient_id) {
    store.delete(SCHEDULE_PATIENT_COOKIE);
    params.set("lookup", "none");
    redirect(`/schedule?${params.toString()}`);
  }

  const { data: identity } = await supabase.auth.getUser();
  if (!identity.user) redirect("/login");
  store.set(SCHEDULE_PATIENT_COOKIE, sealSelection(q, p.patient_id, identity.user.id, facility.organization_id), {
    ...authCookieOptions(), maxAge: 60 * 30,
  });

  const qs = params.toString();
  redirect(qs ? `/schedule?${qs}` : "/schedule");
}

/** Books a slot and bounces back to the schedule with the refusal reason, if any. */
export async function bookAppointment(formData: FormData) {
  const supabase = await createServerSupabase();
  const facility = await requireFacilityOrRedirect(supabase, "/schedule");
  const selection = await readSchedulePatient(supabase, facility.organization_id);
  if (!selection || selection.patient_id !== String(formData.get("patientId") ?? "")) redirect("/schedule?err=patient_selection_expired");

  const day = String(formData.get("date") ?? "");

  const { data, error } = await supabase.rpc("api_book_appointment", {
    p_patient_id: String(formData.get("patientId") ?? ""),
    p_practitioner_id: String(formData.get("practitionerId") ?? ""),
    p_organization_id: facility.organization_id,
    p_start_time: String(formData.get("start") ?? ""),
    p_end_time: String(formData.get("end") ?? ""),
    p_description: String(formData.get("description") ?? "") || null,
  });

  type Alternative = { start: string; end: string; start_local: string; end_local: string };
  const result = (data ?? {}) as {
    booked?: boolean;
    reason?: string;
    alternatives?: Alternative[];
  };
  if (error || !result.booked) {
    const reason = publicErrorCode(error?.message ?? result.reason);
    const practitionerId = String(formData.get("practitionerId") ?? "");
    const params = new URLSearchParams({ date: day, err: reason });
    if (practitionerId) params.set("practitioner", practitionerId);
    if (result.reason === "slot_taken") {
      const alternatives = (result.alternatives ?? []).map(
        ({ start, end, start_local, end_local }) => ({ start, end, start_local, end_local }),
      );
      if (alternatives.length) params.set("alts", JSON.stringify(alternatives));
    }
    redirect(`/schedule?${params.toString()}`);
  }

  (await cookies()).delete(SCHEDULE_PATIENT_COOKIE);
  redirect(day ? `/queue?ok=booked&date=${encodeURIComponent(day)}` : "/queue?ok=booked");
}
