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

// Fail-closed step-up shared by the membership actions below.
async function verifyStepUp(
  supabase: Awaited<ReturnType<typeof createServerSupabase>>,
  targetUserId: string,
  password: string,
) {
  if (!password) backToUser(targetUserId, { err: "reauth_failed" });
  const { data, error } = await supabase.rpc("api_verify_password", { p_password: password });
  if (error) backToUser(targetUserId, { err: publicErrorCode(error.message) });
  if (data !== true) backToUser(targetUserId, { err: "reauth_failed" });
}

export async function changeStaffRole(formData: FormData) {
  const supabase = await createServerSupabase();
  const targetUserId = String(formData.get("targetUserId") ?? "").trim();
  const membershipId = String(formData.get("membershipId") ?? "").trim();
  const role = String(formData.get("role") ?? "").trim();

  if (!targetUserId) backToStaff({ err: "invalid_argument" });
  if (!membershipId) backToUser(targetUserId, { err: "invalid_argument" });
  if (!ASSIGNABLE_ROLES.has(role)) backToUser(targetUserId, { err: "invalid_role" });

  await verifyStepUp(supabase, targetUserId, String(formData.get("stepupPassword") ?? ""));

  const { error } = await supabase.rpc("api_change_membership_role", {
    p_membership_id: membershipId,
    p_role: role,
  });
  if (error) backToUser(targetUserId, { err: publicErrorCode(error.message) });

  revalidatePath("/staff");
  revalidatePath(`/staff/${targetUserId}`);
  backToUser(targetUserId, { ok: "role_changed" });
}

export async function endStaffAccess(formData: FormData) {
  const supabase = await createServerSupabase();
  const targetUserId = String(formData.get("targetUserId") ?? "").trim();
  const membershipId = String(formData.get("membershipId") ?? "").trim();

  if (!targetUserId) backToStaff({ err: "invalid_argument" });
  if (!membershipId) backToUser(targetUserId, { err: "invalid_argument" });

  await verifyStepUp(supabase, targetUserId, String(formData.get("stepupPassword") ?? ""));

  // Sessions are revoked first: api_revoke_user_sessions only lets a facility admin act on someone who
  // still shares an active membership with them, so after the membership ends it would refuse.
  const { error: revokeError } = await supabase.rpc("api_revoke_user_sessions", {
    p_user_id: targetUserId,
  });
  if (revokeError) backToUser(targetUserId, { err: publicErrorCode(revokeError.message) });

  const { error } = await supabase.rpc("api_end_membership", {
    p_membership_id: membershipId,
    p_reason: "ended_by_administrator",
  });
  if (error) backToUser(targetUserId, { err: publicErrorCode(error.message) });

  revalidatePath("/staff");
  revalidatePath(`/staff/${targetUserId}`);
  backToUser(targetUserId, { ok: "access_ended" });
}
