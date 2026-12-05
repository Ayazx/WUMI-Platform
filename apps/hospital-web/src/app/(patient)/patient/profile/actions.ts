"use server";

import { publicErrorCode } from "@/lib/errors";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createServerSupabase } from "@/lib/supabase/server";

export async function savePatientIdentity(formData: FormData) {
  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const givenName = String(formData.get("givenName") ?? "").trim() || null;
  const familyName = String(formData.get("familyName") ?? "").trim() || null;
  const gender = String(formData.get("gender") ?? "").trim() || null;
  const birthDate = String(formData.get("birthDate") ?? "").trim() || null;
  const identifierTypeRaw = String(formData.get("identifierType") ?? "").trim();
  const identifierValue =
    String(formData.get("identifierValue") ?? "").trim() || null;

  const identifierType =
    identifierValue &&
    (identifierTypeRaw === "cnic" ||
      identifierTypeRaw === "bform" ||
      identifierTypeRaw === "passport")
      ? identifierTypeRaw
      : null;

  const versionInput = String(formData.get("baseVersion") ?? "0");
  const version = Number(versionInput);
  if (
    !/^\d+$/.test(versionInput) ||
    !Number.isSafeInteger(version) ||
    version < 0
  ) {
    redirect("/patient/profile?err=conflict");
  }

  const identity = {
    p_identifier_type: identifierType,
    p_cnic: identifierType === "cnic" ? identifierValue : null,
    p_bform: identifierType === "bform" ? identifierValue : null,
    p_passport: identifierType === "passport" ? identifierValue : null,
    p_given_name: givenName,
    p_family_name: familyName,
    p_gender: gender,
    p_birth_date: birthDate,
  };
  let { error } = await supabase.rpc("api_save_patient_identity", {
    ...identity,
    p_base_version: version,
  });
  // PostgREST could not resolve the newer signature, so the first call performed no write.
  if (error?.code === "PGRST202" && version === 0) {
    ({ error } = await supabase.rpc("api_save_patient_identity", identity));
  }

  if (error?.code === "PGRST202" && version > 0) {
    redirect("/patient/profile?err=identity_version_unavailable");
  }
  if (error) {
    redirect(`/patient/profile?err=${encodeURIComponent(publicErrorCode(error.message))}`);
  }

  revalidatePath("/patient");
  revalidatePath("/patient/card");
  revalidatePath("/patient/profile");
  redirect("/patient/profile?ok=identity");
}

export async function updateEmergencyContact(formData: FormData) {
  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const name = String(formData.get("emergencyName") ?? "").trim();
  const phone = String(formData.get("emergencyPhone") ?? "").trim();

  const { error } = await supabase.rpc("api_update_emergency_contact", {
    p_name: name,
    p_phone: phone,
    p_base_version: null,
  });

  if (error) {
    redirect(
      `/patient/profile?section=contact&err=${encodeURIComponent(publicErrorCode(error.message))}`,
    );
  }

  revalidatePath("/patient/card");
  revalidatePath("/patient/profile");
  redirect("/patient/profile?ok=emergency");
}

export async function probeUnclaimedRecord(formData: FormData) {
  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const cnic = String(formData.get("claimCnic") ?? "").trim();
  if (!cnic) {
    redirect("/patient/profile?section=link&err=invalid_cnic");
  }

  const { data, error } = await supabase.rpc("api_probe_unclaimed_record", {
    p_cnic: cnic,
  });

  if (error) {
    redirect(
      `/patient/profile?section=link&err=${encodeURIComponent(publicErrorCode(error.message))}`,
    );
  }

  const rec = (data ?? null) as {
    patient_id?: string;
    given_name_initial?: string | null;
    family_name_initial?: string | null;
    birth_year?: number | null;
    cnic_masked?: string | null;
  } | null;

  if (!rec?.patient_id) {
    redirect("/patient/profile?section=link&err=not_found");
  }

  const params = new URLSearchParams({
    probe_id: rec.patient_id,
    probe_initials: [rec.given_name_initial, rec.family_name_initial]
      .filter(Boolean)
      .join(" "),
    probe_masked: rec.cnic_masked ?? "",
    probe_year: rec.birth_year ? String(rec.birth_year) : "",
  });

  redirect(`/patient/profile?${params.toString()}`);
}

export async function redeemClaimCode(formData: FormData) {
  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const patientId = String(formData.get("claimPatientId") ?? "").trim();
  const code = String(formData.get("claimCode") ?? "").trim();

  if (!patientId || !code) {
    redirect("/patient/profile?section=link&err=invalid_argument");
  }

  const { error } = await supabase.rpc("api_claim_with_code", {
    p_patient_id: patientId,
    p_code: code,
    p_pending_consent: null,
  });

  if (error) {
    redirect(
      `/patient/profile?probe_id=${encodeURIComponent(patientId)}&err=${encodeURIComponent(publicErrorCode(error.message))}`,
    );
  }

  revalidatePath("/patient");
  revalidatePath("/patient/card");
  revalidatePath("/patient/profile");
  revalidatePath("/patient/records");
  redirect("/patient/profile?ok=claimed");
}
