"use server";

import { publicErrorCode } from "@/lib/errors";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireFacilityOrRedirect } from "@/lib/action-helpers";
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

const back = (params: Record<string, string>) => {
  const qs = new URLSearchParams(params).toString();
  redirect(`/staff?${qs}`);
};

function extractInviteCode(data: unknown): string | null {
  if (typeof data === "string" && data.trim().length > 0) return data.trim();
  if (Array.isArray(data) && data.length > 0) return extractInviteCode(data[0]);
  if (data && typeof data === "object") {
    const row = data as Record<string, unknown>;
    const candidate = row.invite_code ?? row.code;
    if (typeof candidate === "string" && candidate.trim().length > 0) {
      return candidate.trim();
    }
  }
  return null;
}

export async function acceptStaffInvite(formData: FormData) {
  const supabase = await createServerSupabase();
  const inviteCode = String(formData.get("inviteCode") ?? "").trim();
  // A not-yet-staff account cannot open /staff (the shell sends it to the portal), so it accepts
  // from My profile; errors go back there or they would be lost in that redirect.
  const fail = (err: string) =>
    formData.get("from") === "profile"
      ? redirect(`/patient/profile?section=staff&err=${encodeURIComponent(err)}`)
      : back({ err });

  if (!inviteCode) {
    fail("invalid_argument");
  }

  const { error } = await supabase.rpc("api_accept_staff_invite", {
    p_invite_code: inviteCode,
  });

  if (error) fail(publicErrorCode(error.message));

  revalidatePath("/staff");
  revalidatePath("/");
  back({ ok: "joined" });
}

export async function createStaffInvite(formData: FormData) {
  const supabase = await createServerSupabase();
  const facility = await requireFacilityOrRedirect(supabase, "/staff");

  const role = String(formData.get("role") ?? "").trim();
  const invitedEmail = String(formData.get("invitedEmail") ?? "").trim();

  if (!ASSIGNABLE_ROLES.has(role)) {
    back({ err: "invalid_role" });
  }

  const { data, error } = await supabase.rpc("api_create_staff_invite", {
    p_facility_id: facility.organization_id,
    p_role: role,
    p_invited_email: invitedEmail || null,
  });

  if (error) back({ err: publicErrorCode(error.message) });

  const code = extractInviteCode(data);
  revalidatePath("/staff");
  if (code) {
    back({ ok: "invited", code });
  }
  back({ ok: "invited" });
}

export async function approveStaffMember(formData: FormData) {
  const supabase = await createServerSupabase();
  const targetUserId = String(formData.get("targetUserId") ?? "").trim();
  const role = String(formData.get("role") ?? "").trim();

  if (!targetUserId || !ASSIGNABLE_ROLES.has(role)) {
    back({ err: "invalid_role" });
  }

  const { error } = await supabase.rpc("api_approve_staff_member", {
    p_target_user_id: targetUserId,
    p_role: role,
  });

  if (error) back({ err: publicErrorCode(error.message) });

  revalidatePath("/staff");
  back({ ok: "approved" });
}
