"use server";

import { publicErrorCode } from "@/lib/errors";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createServerSupabase } from "@/lib/supabase/server";

const ASSIGNABLE_ROLES = new Set([
  "doctor",
  "nurse",
  "lab_technician",
  "lab_admin",
  "pharmacist",
  "clinic_admin",
  "hospital_admin",
]);

const VALID_EFFECTS = new Set(["grant", "deny"]);

function backToStaff(params: Record<string, string>): never {
  const qs = new URLSearchParams(params).toString();
  redirect(`/staff?${qs}`);
}

function backToUser(userId: string, params: Record<string, string>): never {
  const qs = new URLSearchParams(params).toString();
  redirect(`/staff/${encodeURIComponent(userId)}?${qs}`);
}

export async function approveStaffDetail(formData: FormData) {
  const supabase = await createServerSupabase();
  const targetUserId = String(formData.get("targetUserId") ?? "").trim();
  const role = String(formData.get("role") ?? "").trim();

  if (!targetUserId) {
    backToStaff({ err: "invalid_argument" });
  }
  if (!ASSIGNABLE_ROLES.has(role)) {
    backToUser(targetUserId, { err: "invalid_role" });
  }

  const { error } = await supabase.rpc("api_approve_staff_member", {
    p_target_user_id: targetUserId,
    p_role: role,
  });

  if (error) backToUser(targetUserId, { err: publicErrorCode(error.message) });

  revalidatePath("/staff");
  revalidatePath(`/staff/${targetUserId}`);
  backToUser(targetUserId, { ok: "approved" });
}

export async function setStaffOverride(formData: FormData) {
  const supabase = await createServerSupabase();
  const targetUserId = String(formData.get("targetUserId") ?? "").trim();
  const permission = String(formData.get("permission") ?? "").trim();
  const effect = String(formData.get("effect") ?? "").trim();
  const reason = String(formData.get("reason") ?? "").trim();
  const facilityId = String(formData.get("facilityId") ?? "").trim();
  const stepupPassword = String(formData.get("stepupPassword") ?? "");

  if (!targetUserId) {
    backToStaff({ err: "invalid_argument" });
  }
  if (!permission || !VALID_EFFECTS.has(effect)) {
    backToUser(targetUserId, { err: "invalid_argument" });
  }

  // Step-up password verification (fail-closed): must verify BEFORE writing override.
  if (!stepupPassword) {
    backToUser(targetUserId, { err: "reauth_failed" });
  }

  const { data: verified, error: verifyError } = await supabase.rpc("api_verify_password", {
    p_password: stepupPassword,
  });

  if (verifyError) {
    backToUser(targetUserId, { err: publicErrorCode(verifyError.message) });
  }
  if (verified !== true) {
    backToUser(targetUserId, { err: "reauth_failed" });
  }

  const { error } = await supabase.rpc("api_admin_set_override", {
    p_target_user_id: targetUserId,
    p_permission: permission,
    p_effect: effect,
    p_facility_id: facilityId || null,
    p_reason: reason || null,
  });

  if (error) backToUser(targetUserId, { err: publicErrorCode(error.message) });

  revalidatePath("/staff");
  revalidatePath(`/staff/${targetUserId}`);
  backToUser(targetUserId, { ok: "override_set" });
}

export async function clearStaffOverride(formData: FormData) {
  const supabase = await createServerSupabase();
  const targetUserId = String(formData.get("targetUserId") ?? "").trim();
  const permission = String(formData.get("permission") ?? "").trim();
  const facilityId = String(formData.get("facilityId") ?? "").trim();
  const stepupPassword = String(formData.get("stepupPassword") ?? "");

  if (!targetUserId) {
    backToStaff({ err: "invalid_argument" });
  }
  if (!permission) {
    backToUser(targetUserId, { err: "invalid_argument" });
  }

  // Step-up password verification (fail-closed): must verify BEFORE clearing override.
  if (!stepupPassword) {
    backToUser(targetUserId, { err: "reauth_failed" });
  }

  const { data: verified, error: verifyError } = await supabase.rpc("api_verify_password", {
    p_password: stepupPassword,
  });

  if (verifyError) {
    backToUser(targetUserId, { err: publicErrorCode(verifyError.message) });
  }
  if (verified !== true) {
    backToUser(targetUserId, { err: "reauth_failed" });
  }

  const { error } = await supabase.rpc("api_admin_clear_override", {
    p_target_user_id: targetUserId,
    p_permission: permission,
    p_facility_id: facilityId || null,
  });

  if (error) backToUser(targetUserId, { err: publicErrorCode(error.message) });

  revalidatePath("/staff");
  revalidatePath(`/staff/${targetUserId}`);
  backToUser(targetUserId, { ok: "override_cleared" });
}
