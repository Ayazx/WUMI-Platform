"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { publicErrorCode, refusal } from "@/lib/errors";
import {
  buildVerificationPayload,
  parseHoursForm,
  parseList,
  parseQualifications,
  rupeesToMinor,
  type SetupStepKey,
} from "@/lib/practitioner-onboarding";
import { createServerSupabase } from "@/lib/supabase/server";
import { readOnboarding } from "./data";

const fieldsOf = (formData: FormData) =>
  Object.fromEntries([...formData.entries()].filter(([, v]) => typeof v === "string")) as Record<string, string>;

const stepBack = (step: SetupStepKey, key: "ok" | "err", value: string): never =>
  redirect(`/practice/setup/${step}?${key}=${encodeURIComponent(value)}`);

const requestIdOf = (formData: FormData) => {
  const id = String(formData.get("requestId") ?? "");
  return /^[0-9a-f-]{36}$/i.test(id) ? id : crypto.randomUUID();
};

export type CredentialState = { error: string | null };

export async function submitVerification(_prev: CredentialState, formData: FormData): Promise<CredentialState> {
  const built = buildVerificationPayload(fieldsOf(formData));
  if ("error" in built) return { error: refusal(built.error) };
  const supabase = await createServerSupabase();
  const { error } = await supabase.rpc("api_submit_practitioner_verification", {
    p_payload: built.payload,
    p_request_id: requestIdOf(formData),
  });
  if (error) return { error: refusal(error.message) };
  revalidatePath("/practice/setup", "layout");
  redirect("/practice/setup/status?ok=submitted");
}

/** Every post-approval step re-reads the live profile version so a stale tab gets version_conflict. */
async function practitionerContext(step: SetupStepKey) {
  const supabase = await createServerSupabase();
  const { data, error } = await readOnboarding(supabase);
  if (error || !data?.practice) stepBack(step, "err", publicErrorCode(error ?? "practitioner_not_verified"));
  return { supabase, onboarding: data! };
}

async function saveDetails(step: SetupStepKey, formData: FormData, payload: Record<string, unknown>) {
  const { supabase } = await practitionerContext(step);
  const { error } = await supabase.rpc("api_set_my_practice_details", {
    p_payload: payload,
    p_base_version: Number(formData.get("baseVersion")),
    p_request_id: requestIdOf(formData),
  });
  if (error) stepBack(step, "err", publicErrorCode(error.message));
  revalidatePath("/practice/setup", "layout");
  stepBack(step, "ok", "saved");
}

export async function savePractice(formData: FormData) {
  const f = fieldsOf(formData);
  const lat = f.map_lat?.trim();
  const lng = f.map_lng?.trim();
  if (Boolean(lat) !== Boolean(lng)) stepBack("practice", "err", "invalid_practice_field");
  await saveDetails("practice", formData, {
    practice_name: f.practice_name ?? "",
    booking_mode: f.booking_mode ?? "appointments",
    address: {
      line1: f.line1 ?? "",
      area: f.area ?? "",
      city: f.city ?? "",
      province: f.province ?? "",
      map_pin: lat && lng ? { lat: Number(lat), lng: Number(lng) } : null,
    },
  });
}

export async function saveFeeAndModes(formData: FormData) {
  const f = fieldsOf(formData);
  const showFee = f.show_fee !== "no";
  const fee = f.fee ? rupeesToMinor(f.fee) : null;
  if (showFee && fee === null) stepBack("fee_and_modes", "err", "invalid_practice_field");
  await saveDetails("fee_and_modes", formData, {
    consultation_modes: formData.getAll("consultation_modes").map(String),
    fee_minor: fee,
    fee_currency: "PKR",
    show_fee: showFee,
    fee_hidden_reason: showFee ? null : (f.fee_hidden_reason ?? ""),
  });
}

export async function saveServices(formData: FormData) {
  await saveDetails("services", formData, { services: parseList(String(formData.get("services") ?? "")) });
}

export async function saveHours(formData: FormData) {
  const parsed = parseHoursForm(fieldsOf(formData));
  if ("error" in parsed) stepBack("hours", "err", parsed.error);
  const { supabase, onboarding } = await practitionerContext("hours");
  const { practitioner_id, facility_id } = onboarding.practice!;
  for (const row of (parsed as Extract<typeof parsed, { rows: unknown }>).rows) {
    if (!row.open && !row.id) continue; // a day that was never open stays absent
    const { error } = await supabase.rpc("api_upsert_availability_template", {
      p_practitioner_id: practitioner_id,
      p_organization_id: facility_id,
      p_weekday: row.weekday,
      p_starts_at_local: row.starts,
      p_ends_at_local: row.ends,
      p_slot_minutes: row.slotMinutes,
      p_active: row.open,
      p_id: row.id,
    });
    if (error) stepBack("hours", "err", publicErrorCode(error.message));
  }
  revalidatePath("/practice/setup", "layout");
  stepBack("hours", "ok", "saved");
}

export async function saveProfile(formData: FormData) {
  const f = fieldsOf(formData);
  const years = f.years_in_practice?.trim();
  const payload: Record<string, unknown> = {
    display_name: f.display_name ?? "",
    title: f.title ?? "Dr.",
    gender: f.gender || "prefer_not_to_say",
    bio: f.bio ?? "",
    languages: parseList(f.languages ?? ""),
    years_in_practice: years ? Number(years) : null,
    qualifications: parseQualifications(f.qualifications ?? ""),
  };
  if (f.photo_path) payload.photo_path = f.photo_path;
  const { supabase } = await practitionerContext("profile");
  const { error } = await supabase.rpc("api_update_my_practitioner_profile", {
    p_payload: payload,
    p_base_version: Number(formData.get("baseVersion")),
    p_request_id: requestIdOf(formData),
  });
  if (error) stepBack("profile", "err", publicErrorCode(error.message));
  revalidatePath("/practice/setup", "layout");
  stepBack("profile", "ok", "saved");
}

export async function submitForPublication(formData: FormData) {
  const supabase = await createServerSupabase();
  const { error } = await supabase.rpc("api_submit_profile_for_publication", { p_request_id: requestIdOf(formData) });
  if (error) stepBack("publish", "err", publicErrorCode(error.message));
  revalidatePath("/practice/setup", "layout");
  stepBack("publish", "ok", "submitted");
}
