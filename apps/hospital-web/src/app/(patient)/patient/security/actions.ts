"use server";

import { publicErrorCode } from "@/lib/errors";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createServerSupabase } from "@/lib/supabase/server";

type Revoked = { revoked?: number };

async function revokeTargets(sessionIds: string[] | null) {
  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  let targets = sessionIds;
  if (targets === null) {
    const { data, error } = await supabase.rpc("api_list_my_sessions");
    if (error) {
      redirect(`/patient/security?err=${encodeURIComponent(publicErrorCode(error.message))}`);
    }
    targets = ((data ?? []) as { session_id: string; is_current: boolean }[])
      .filter((s) => !s.is_current)
      .map((s) => s.session_id);
  }

  let revoked = 0;
  for (const id of targets) {
    const { data, error } = await supabase.rpc("api_revoke_user_sessions", {
      p_user_id: user.id,
      p_session_id: id,
    });
    if (error) {
      redirect(`/patient/security?err=${encodeURIComponent(publicErrorCode(error.message))}`);
    }
    revoked += Number((data as Revoked | null)?.revoked ?? 0);
  }

  revalidatePath("/patient/security");
  redirect(
    `/patient/security?ok=${sessionIds === null ? "others" : "one"}&n=${revoked}`,
  );
}

export async function revokePatientSession(formData: FormData) {
  const id = String(formData.get("sessionId") ?? "").trim();
  await revokeTargets(id ? [id] : []);
}

export async function revokeOtherPatientSessions() {
  await revokeTargets(null);
}

export async function changePatientPassword(formData: FormData) {
  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const currentPassword = String(formData.get("currentPassword") ?? "");
  const newPassword = String(formData.get("newPassword") ?? "");
  const confirmPassword = String(formData.get("confirmPassword") ?? "");

  if (!currentPassword || !newPassword) {
    redirect("/patient/security?err=invalid_argument");
  }
  if (newPassword.length < 10) {
    redirect("/patient/security?err=password_too_short");
  }
  if (newPassword !== confirmPassword) {
    redirect("/patient/security?err=password_mismatch");
  }

  const verifyRes = await supabase.rpc("api_verify_password", {
    p_password: currentPassword,
  });

  if (verifyRes.error || verifyRes.data !== true) {
    redirect("/patient/security?err=step_up_required");
  }

  const { error: updateErr } = await supabase.auth.updateUser({
    password: newPassword,
  });

  if (updateErr) {
    redirect(`/patient/security?err=${encodeURIComponent(publicErrorCode(updateErr.message))}`);
  }

  revalidatePath("/patient/security");
  redirect("/patient/security?ok=password");
}
