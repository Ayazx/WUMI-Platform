"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { RETURN_COOKIE } from "@/lib/auth/session";
import { publicErrorCode } from "@/lib/errors";
import {
  isNoIdReason,
  normalizeIdentifier,
  WELCOME_LATER_COOKIE,
  welcomePath,
  type OnboardingState,
} from "@/lib/patient-onboarding.mjs";
import { readOnboardingState, type Supabase } from "@/lib/patient-onboarding-state";
import { createServerSupabase } from "@/lib/supabase/server";
import { normalizePhone } from "@/lib/patient-registration.mjs";

function field(formData: FormData, name: string): string {
  return String(formData.get(name) ?? "").trim();
}

/** Every write carries the request id rendered into its form, so a double submit replays. */
function requestId(formData: FormData): string {
  const id = field(formData, "requestId");
  return /^[0-9a-f-]{36}$/i.test(id) ? id : crypto.randomUUID();
}

function fail(slug: string, raw: string | undefined | null): never {
  redirect(`/patient/welcome/${slug}?err=${encodeURIComponent(publicErrorCode(raw))}`);
}

async function stateOrFail(supabase: Supabase, slug: string): Promise<OnboardingState> {
  const state = await readOnboardingState(supabase);
  if (!state) fail(slug, "request_failed");
  return state;
}

function linked(): never {
  revalidatePath("/patient", "layout");
  redirect("/patient?ok=record_linked");
}

/**
 * Runs a versioned write with the version the page rendered, saving a state read on every press.
 * Only when that version is stale (an old tab, the back button) does it read the state and retry.
 */
async function withVersion<T>(
  supabase: Supabase,
  formData: FormData,
  slug: string,
  write: (version: number) => PromiseLike<{ data: T; error: { message: string } | null }>,
) {
  const rendered = field(formData, "version");
  if (/^\d+$/.test(rendered)) {
    const first = await write(Number(rendered));
    if (publicErrorCode(first.error?.message) !== "version_conflict") return first;
  }
  return write((await stateOrFail(supabase, slug)).version);
}

export async function answerEntryQuestion(formData: FormData) {
  const supabase = await createServerSupabase();
  const answer = field(formData, "answer");
  const id = requestId(formData);
  const { data, error } = await withVersion(supabase, formData, "question", (version) =>
    supabase.rpc("api_set_onboarding_answer", {
      p_entry_answer: answer,
      p_base_version: version,
      p_request_id: id,
    }),
  );
  if (error) fail("question", error.message);
  redirect(welcomePath((data as OnboardingState).next_step));
}

export async function findClinicRecord(formData: FormData) {
  const supabase = await createServerSupabase();
  const identifier = normalizeIdentifier(formData.get("identifier"));
  if (!identifier) fail("find", "invalid_identifier");
  const { data, error } = await supabase.rpc("api_find_clinic_record", {
    p_identifier: identifier,
    p_request_id: requestId(formData),
  });
  if (error) fail("find", error.message);
  const result = (data as { result?: string } | null)?.result;
  redirect(result === "match" ? "/patient/welcome/confirm" : "/patient/welcome/setup?notice=no_match");
}

export async function markRecordNotMe(formData: FormData) {
  const supabase = await createServerSupabase();
  const state = await stateOrFail(supabase, "confirm");
  if (state.candidate?.patient_id) {
    const { error } = await supabase.rpc("api_mark_record_not_me", {
      p_patient_id: state.candidate.patient_id,
      p_request_id: requestId(formData),
    });
    if (error) fail("confirm", error.message);
  }
  redirect("/patient/welcome/setup?notice=not_me");
}

export async function claimWithClinicCode(formData: FormData) {
  const supabase = await createServerSupabase();
  const code = field(formData, "code");
  const state = await stateOrFail(supabase, "code");
  // The record id comes from this account's own search, never from the form.
  const patientId = state.candidate?.patient_id;
  if (!patientId) redirect(welcomePath(state.next_step));
  if (!code) fail("code", "invalid_argument");
  const { data, error } = await supabase.rpc("api_claim_with_code", {
    p_patient_id: patientId,
    p_code: code,
    p_pending_consent: null,
  });
  if (error) {
    // already_claimed / invalid_code raised: say only that it could not be linked online.
    redirect("/patient/welcome/lost?notice=cannot_link");
  }
  const status = (data as { status?: string } | null)?.status;
  if (status === "claimed" || status === "already_linked") linked();
  if (status === "admin_review") redirect("/patient/welcome/lost?notice=locked");
  redirect("/patient/welcome/code?err=wrong_code");
}

export async function requestClaimOtp(formData: FormData) {
  const supabase = await createServerSupabase();
  const state = await stateOrFail(supabase, "lost");
  const patientId = state.candidate?.patient_id;
  if (!patientId) redirect(welcomePath(state.next_step));
  const { data, error } = await supabase.rpc("api_request_claim_otp", {
    p_patient_id: patientId,
    p_request_id: requestId(formData),
  });
  if (error) fail("lost", error.message);
  const sent = (data as { result?: string } | null)?.result === "sent";
  redirect(sent ? "/patient/welcome/otp" : "/patient/welcome/lost?notice=otp_unavailable");
}

export async function claimWithOtp(formData: FormData) {
  const supabase = await createServerSupabase();
  const code = field(formData, "code");
  const state = await stateOrFail(supabase, "otp");
  const patientId = state.candidate?.patient_id;
  if (!patientId) redirect(welcomePath(state.next_step));
  const { data, error } = await supabase.rpc("api_claim_with_otp", {
    p_patient_id: patientId,
    p_code: code,
    p_request_id: requestId(formData),
  });
  if (error) {
    if (publicErrorCode(error.message) === "otp_expired") redirect("/patient/welcome/lost?err=otp_expired");
    fail("otp", error.message);
  }
  const result = data as { linked?: boolean; status?: string } | null;
  if (result?.linked) linked();
  if (result?.status === "locked_admin_review") redirect("/patient/welcome/lost?notice=locked");
  redirect("/patient/welcome/otp?err=wrong_code");
}

export async function requestInPersonClaim(formData: FormData) {
  const supabase = await createServerSupabase();
  const state = await stateOrFail(supabase, "lost");
  const patientId = state.candidate?.patient_id;
  if (!patientId) redirect(welcomePath(state.next_step));
  const { error } = await supabase.rpc("api_request_in_person_claim", {
    p_patient_id: patientId,
    p_request_id: requestId(formData),
  });
  if (error) fail("lost", error.message);
  redirect("/patient/welcome/desk");
}

export async function chooseOnboardingPath(formData: FormData) {
  const supabase = await createServerSupabase();
  const path = field(formData, "path");
  const id = requestId(formData);
  const { data, error } = await withVersion(supabase, formData, "setup", (version) =>
    supabase.rpc("api_choose_onboarding_path", {
      p_path: path,
      p_base_version: version,
      p_request_id: id,
    }),
  );
  if (error) {
    if (publicErrorCode(error.message) === "minimum_identity_required") {
      redirect("/patient/welcome/identity?then=defer");
    }
    fail("setup", error.message);
  }
  redirect(welcomePath((data as OnboardingState).next_step));
}

export async function saveMinimumIdentity(formData: FormData) {
  const supabase = await createServerSupabase();
  const then = field(formData, "then") === "defer" ? "defer" : "";
  const back = then ? "identity?then=defer&" : "identity?";
  const bad = (code: string): never => redirect(`/patient/welcome/${back}err=${code}`);

  const givenName = field(formData, "givenName");
  const familyName = field(formData, "familyName");
  const birthDate = field(formData, "birthDate");
  const gender = field(formData, "gender");
  const phone = normalizePhone(formData.get("phone"));
  const idType = field(formData, "idType");
  const noIdReason = field(formData, "noIdReason");
  if (!givenName || !familyName || !/^\d{4}-\d{2}-\d{2}$/.test(birthDate) || !gender) bad("minimum_identity_required");
  if (!phone) bad("invalid_phone");

  let identifier: string | null = null;
  if (idType === "cnic" || idType === "bform") {
    identifier = normalizeIdentifier(formData.get("idValue"));
    if (!identifier) bad("invalid_identifier");
  } else if (idType === "passport") {
    identifier = field(formData, "idValue").toUpperCase();
    if (!/^[A-Z0-9]{6,12}$/.test(identifier)) bad("invalid_argument");
  } else if (!isNoIdReason(noIdReason)) {
    bad("minimum_identity_required");
  }

  const state = await stateOrFail(supabase, "identity");
  const { data: patientId, error: idError } = await supabase.rpc("api_save_patient_identity", {
    p_identifier_type: identifier ? idType : null,
    p_cnic: idType === "cnic" ? identifier : null,
    p_bform: idType === "bform" ? identifier : null,
    p_passport: idType === "passport" ? identifier : null,
    p_given_name: givenName,
    p_family_name: familyName,
    p_gender: gender,
    p_birth_date: birthDate,
    p_base_version: 0,
  });
  if (idError) {
    // A clinic already registered this CNIC: claim that record instead of making a second one.
    if (publicErrorCode(idError.message) === "cnic_matches_existing_record") {
      redirect("/patient/welcome/find?notice=existing_record");
    }
    bad(encodeURIComponent(publicErrorCode(idError.message)));
  }

  const { error: phoneError } = await supabase.rpc("api_complete_claim_info", {
    p_patient_id: patientId,
    p_email: null,
    p_birth_date: null,
    p_gender: null,
    p_phone: phone,
  });
  if (phoneError) bad(encodeURIComponent(publicErrorCode(phoneError.message)));

  const path = then === "defer" ? "defer_to_clinician" : state.path ?? "self_onboard";
  const { data, error } = await supabase.rpc("api_choose_onboarding_path", {
    p_path: path,
    p_base_version: state.version,
    p_request_id: requestId(formData),
    p_no_identifier_reason: identifier ? null : noIdReason,
  });
  if (error) bad(encodeURIComponent(publicErrorCode(error.message)));
  revalidatePath("/patient", "layout");

  // A visitor who pressed "Book" on the public directory before signing up goes back to that
  // booking once minimum identity exists (D-2); the rest of the setup waits on the home card.
  const store = await cookies();
  const pending = store.get(RETURN_COOKIE)?.value ?? "";
  if (/^\/patient\/book\/[a-z0-9-]+$/.test(pending)) {
    store.delete(RETURN_COOKIE);
    redirect(pending);
  }
  redirect(welcomePath((data as OnboardingState).next_step));
}

/** "Not now": stop the first-run redirect on this device; the home card keeps the way back. */
export async function finishLater() {
  const store = await cookies();
  store.set(WELCOME_LATER_COOKIE, "1", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/patient",
    maxAge: 60 * 60 * 24 * 30,
  });
  redirect("/patient");
}
