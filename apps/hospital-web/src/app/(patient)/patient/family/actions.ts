"use server";

import { revalidatePath } from "next/cache";
import { isUnreachable, refusal as formatRefusal } from "@/lib/errors";
import { createServerSupabase } from "@/lib/supabase/server";

export type FamilyServerActionResult = {
  ok: boolean;
  error?: string;
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const DEPENDENT_GENDERS = ["male", "female", "other", "unknown"];
const RELATIONSHIPS = ["child", "parent", "spouse", "sibling", "guardian", "caregiver"];

/** Refusal codes raised by the 0220 RPCs mapped to a human sentence (API-03: never a bare code). */
const REFUSAL_MESSAGES: Record<string, string> = {
  not_authenticated: "Your session expired. Sign in again.",
  not_authorized: "You do not have permission to change this family link.",
  invalid_argument: "Some details were not valid. Check the fields and try again.",
  invalid_state: "This link has already been removed.",
  limit_exceeded:
    "The maximum number of active family links (12) has been reached. Remove an existing link before adding another.",
  already_exists: "This person is already linked to your chart.",
  not_found: "No Wumi account was found for that email address.",
  rate_limited:
    "Too many requests from this account in this window. Nothing was changed. Wait until the window ends, then try once more.",
  rate_limit_exceeded:
    "Too many requests from this account in this window. Nothing was changed. Wait until the window ends, then try once more.",
};

function refusal(error: { message?: string } | null | undefined): FamilyServerActionResult {
  const code = (error?.message ?? "").trim();
  if (isUnreachable(code)) {
    return { ok: false, error: formatRefusal(code) };
  }
  return {
    ok: false,
    error: REFUSAL_MESSAGES[code] ?? (code ? formatRefusal(code) : "Something went wrong. Try again."),
  };
}

function revalidateFamily(): void {
  revalidatePath("/patient/family");
  revalidatePath("/patient/profile");
  revalidatePath("/patient");
}

function readString(formData: FormData, key: string): string {
  const raw = formData.get(key);
  return typeof raw === "string" ? raw.trim() : "";
}

export async function createDependent(formData: FormData): Promise<FamilyServerActionResult> {
  const givenName = readString(formData, "givenName");
  const familyName = readString(formData, "familyName");
  const gender = readString(formData, "gender");
  const birthDate = readString(formData, "birthDate");
  const relationship = readString(formData, "relationship") || "child";

  if (!givenName || !familyName) {
    return { ok: false, error: "Enter both the given name and the family name." };
  }
  if (!DEPENDENT_GENDERS.includes(gender)) {
    return { ok: false, error: "Select a gender for this dependent." };
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(birthDate)) {
    return { ok: false, error: "Choose the dependent's birth date." };
  }
  if (!RELATIONSHIPS.includes(relationship)) {
    return { ok: false, error: "Select a valid relationship." };
  }

  const supabase = await createServerSupabase();
  const { error } = await supabase.rpc("api_create_dependent_patient", {
    p_given_name: givenName,
    p_family_name: familyName,
    p_gender: gender,
    p_birth_date: birthDate,
    p_relationship: relationship,
  });
  if (error) return refusal(error);

  revalidateFamily();
  return { ok: true };
}

export async function grantFamilyProxy(formData: FormData): Promise<FamilyServerActionResult> {
  const proxyEmail = readString(formData, "proxyEmail");
  const relationship = readString(formData, "relationship") || "caregiver";
  const canManageConsents = formData.get("canManageConsents") === "on";

  if (!proxyEmail || !proxyEmail.includes("@")) {
    return { ok: false, error: "Enter the email address of a Wumi account to invite." };
  }
  if (!RELATIONSHIPS.includes(relationship)) {
    return { ok: false, error: "Select a valid relationship." };
  }

  const supabase = await createServerSupabase();
  const { error } = await supabase.rpc("api_grant_family_proxy", {
    p_proxy_email: proxyEmail,
    p_relationship: relationship,
    p_can_manage_consents: canManageConsents,
  });
  if (error) return refusal(error);

  revalidateFamily();
  return { ok: true };
}

export async function revokeFamilyProxy(formData: FormData): Promise<FamilyServerActionResult> {
  const relationshipId = readString(formData, "relationshipId");
  if (!UUID_RE.test(relationshipId)) {
    return { ok: false, error: "That link could not be found. Reload the page and try again." };
  }

  const supabase = await createServerSupabase();
  const { error } = await supabase.rpc("api_revoke_family_proxy", {
    p_relationship_id: relationshipId,
  });
  if (error) return refusal(error);

  revalidateFamily();
  return { ok: true };
}

export async function setAdolescentConfidentiality(
  formData: FormData,
): Promise<FamilyServerActionResult> {
  const relationshipId = readString(formData, "relationshipId");
  const lock = readString(formData, "lock") === "true";
  const categoriesRaw = readString(formData, "categories");
  const categories = categoriesRaw
    ? categoriesRaw
        .split(",")
        .map((c) => c.trim())
        .filter(Boolean)
    : [];

  if (!UUID_RE.test(relationshipId)) {
    return { ok: false, error: "That link could not be found. Reload the page and try again." };
  }

  const supabase = await createServerSupabase();
  const { error } = await supabase.rpc("api_set_adolescent_confidentiality", {
    p_relationship_id: relationshipId,
    p_lock: lock,
    p_confidential_categories: categories,
  });
  if (error) return refusal(error);

  revalidateFamily();
  return { ok: true };
}

