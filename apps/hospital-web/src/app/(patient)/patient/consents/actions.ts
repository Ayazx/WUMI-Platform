"use server";

import { randomUUID } from "node:crypto";
import { publicErrorCode } from "@/lib/errors";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createServerSupabase } from "@/lib/supabase/server";

function expiryIsoFromDays(daysStr: string): string | null {
  const days = Number(daysStr);
  if (!Number.isFinite(days) || days <= 0) return null;
  const d = new Date();
  d.setDate(d.getDate() + Math.min(365, Math.floor(days)));
  return d.toISOString();
}

export async function setSharingPosture(formData: FormData) {
  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const posture = String(formData.get("posture") ?? "").trim();
  const password = String(formData.get("stepupPassword") ?? "");

  if ((posture !== "private" && posture !== "open") || !password) {
    redirect("/patient/consents?err=step_up_required");
  }

  const { error } = await supabase.rpc("api_set_record_sharing_posture", {
    p_posture: posture,
    p_stepup_password: password,
  });

  if (error) {
    redirect(`/patient/consents?err=${encodeURIComponent(publicErrorCode(error.message))}`);
  }

  revalidatePath("/patient");
  revalidatePath("/patient/consents");
  redirect(`/patient/consents?ok=posture&p=${posture}`);
}

export async function approveConsentRequest(formData: FormData) {
  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const consentId = String(formData.get("consentId") ?? "").trim();
  const accessLevelRaw = String(formData.get("accessLevel") ?? "").trim();
  const expiryDaysRaw = String(formData.get("expiryDays") ?? "").trim();

  if (!consentId) {
    redirect("/patient/consents?err=invalid_argument");
  }

  if (formData.get("approval") !== "requested") {
    if (
      (accessLevelRaw !== "read_only" && accessLevelRaw !== "read_write") ||
      !["0", "7", "30", "90"].includes(expiryDaysRaw)
    ) {
      redirect("/patient/consents?err=invalid_argument");
    }
    const expiresAt = expiryIsoFromDays(expiryDaysRaw);
    const restrictions = await supabase.rpc("api_update_consent_scope", {
      p_consent_id: consentId,
      p_access_level: accessLevelRaw,
      p_expires_at: expiresAt,
      p_clear_expiry: expiryDaysRaw === "0",
    });
    if (restrictions.error) {
      redirect("/patient/consents?err=pending_scope_unavailable");
    }
    const checked = await supabase
      .from("consents")
      .select("access_level, expires_at")
      .eq("id", consentId)
      .eq("status", "proposed")
      .maybeSingle();
    if (
      checked.error ||
      !checked.data ||
      checked.data.access_level !== accessLevelRaw ||
      (expiresAt === null
        ? checked.data.expires_at !== null
        : Date.parse(checked.data.expires_at) !== Date.parse(expiresAt))
    ) {
      redirect("/patient/consents?err=pending_scope_unavailable");
    }
  }
  // The approval RPC activates the existing proposed row without altering its terms.
  const approveRes = await supabase.rpc("api_approve_consent_request", {
    p_consent_id: consentId,
  });
  if (approveRes.error)
    redirect(
      `/patient/consents?err=${encodeURIComponent(publicErrorCode(approveRes.error.message))}`,
    );

  revalidatePath("/patient");
  revalidatePath("/patient/consents");
  redirect("/patient/consents?ok=approved");
}

export async function declineConsentRequest(formData: FormData) {
  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const consentId = String(formData.get("consentId") ?? "").trim();
  if (!consentId) {
    redirect("/patient/consents?err=invalid_argument");
  }

  const { error } = await supabase.rpc("api_revoke_consent", {
    p_consent_id: consentId,
    p_base_version: 0,
  });

  if (error) {
    redirect(`/patient/consents?err=${encodeURIComponent(publicErrorCode(error.message))}`);
  }

  revalidatePath("/patient");
  revalidatePath("/patient/consents");
  redirect("/patient/consents?ok=declined");
}

export async function grantScopedConsent(formData: FormData) {
  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const patientId = String(formData.get("patientId") ?? "").trim();
  const facilityId = String(formData.get("granteeFacilityId") ?? "").trim();
  const accessLevel =
    String(formData.get("accessLevel") ?? "read_only").trim() === "read_write"
      ? "read_write"
      : "read_only";
  const scopeRaw = String(formData.get("scope") ?? "whole").trim();
  const scope = scopeRaw === "category" ? "category" : "whole";
  const categoryRaw = String(formData.get("category") ?? "").trim();
  const category =
    scope === "category" &&
    (categoryRaw === "labs" ||
      categoryRaw === "prescriptions" ||
      categoryRaw === "encounters" ||
      categoryRaw === "imaging")
      ? categoryRaw
      : null;
  const expiresAt = expiryIsoFromDays(String(formData.get("expiryDays") ?? ""));

  if (!patientId || !facilityId) {
    redirect("/patient/consents?err=invalid_argument");
  }

  const { error } = await supabase.rpc("api_grant_scoped_consent", {
    p_patient_id: patientId,
    p_grantee_type: "facility",
    p_access_level: accessLevel,
    p_grantee_user_id: null,
    p_grantee_facility_id: facilityId,
    p_scope: scope,
    p_category: category,
    p_expires_at: expiresAt,
  });

  if (error) {
    redirect(`/patient/consents?err=${encodeURIComponent(publicErrorCode(error.message))}`);
  }

  revalidatePath("/patient");
  revalidatePath("/patient/consents");
  redirect("/patient/consents?ok=granted");
}

export async function updateConsentScope(formData: FormData) {
  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const consentId = String(formData.get("consentId") ?? "").trim();
  const accessLevelRaw = String(formData.get("accessLevel") ?? "").trim();
  const expiryMode = String(formData.get("expiryDays") ?? "").trim();

  if (!consentId) {
    redirect("/patient/consents?err=invalid_argument");
  }

  const accessLevel =
    accessLevelRaw === "read_only" || accessLevelRaw === "read_write"
      ? accessLevelRaw
      : null;
  const clearExpiry = expiryMode === "clear";
  const expiresAt = clearExpiry ? null : expiryIsoFromDays(expiryMode);

  const { error } = await supabase.rpc("api_update_consent_scope", {
    p_consent_id: consentId,
    p_access_level: accessLevel,
    p_expires_at: expiresAt,
    p_clear_expiry: clearExpiry,
  });

  if (error) {
    redirect(`/patient/consents?err=${encodeURIComponent(publicErrorCode(error.message))}`);
  }

  revalidatePath("/patient");
  revalidatePath("/patient/consents");
  redirect("/patient/consents?ok=updated");
}

export async function revokeSingleConsent(formData: FormData) {
  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const consentId = String(formData.get("consentId") ?? "").trim();
  if (!consentId) {
    redirect("/patient/consents?err=invalid_argument");
  }

  const reason =
    String(formData.get("reason") ?? "Patient revoked access").trim() ||
    "Patient revoked access";

  const { data, error } = await supabase.rpc("api_revoke_consent_atomic", {
    p_consent_id: consentId,
    p_reason: reason,
    p_request_id: randomUUID(),
  });

  if (error) {
    redirect(`/patient/consents?err=${encodeURIComponent(publicErrorCode(error.message))}`);
  }

  const fencedAt =
    data && typeof data === "object" && typeof (data as { revoked_at?: unknown }).revoked_at === "string"
      ? (data as { revoked_at: string }).revoked_at
      : new Date().toISOString();

  revalidatePath("/patient");
  revalidatePath("/patient/consents");
  redirect(`/patient/consents?ok=revoked&fenced_at=${encodeURIComponent(fencedAt)}`);
}

export async function revokeAllConsents(formData: FormData) {
  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const patientId = String(formData.get("patientId") ?? "").trim();
  const reason =
    String(formData.get("reason") ?? "Emergency patient revocation").trim() ||
    null;

  if (!patientId) {
    redirect("/patient/consents?err=invalid_argument");
  }

  const { data, error } = await supabase.rpc("api_revoke_all_consents", {
    p_patient_id: patientId,
    p_reason: reason,
  });

  if (error) {
    redirect(`/patient/consents?err=${encodeURIComponent(publicErrorCode(error.message))}`);
  }

  const res = (data ?? {}) as { revoked?: number; requests_rejected?: number };
  const total = Number(res.revoked ?? 0) + Number(res.requests_rejected ?? 0);

  revalidatePath("/patient");
  revalidatePath("/patient/consents");
  redirect(`/patient/consents?ok=revoked_all&n=${total}`);
}
