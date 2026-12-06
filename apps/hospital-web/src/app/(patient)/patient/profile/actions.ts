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
