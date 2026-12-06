"use server";

import { accountSecurityPath, allowAccountChanges, type AccountSurface } from "@/lib/auth/account-access";
import { publicErrorCode } from "@/lib/errors";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createServerSupabase } from "@/lib/supabase/server";

type Revoked = { revoked?: number };

async function revokeTargets(sessionIds: string[] | null, surface: AccountSurface) {
  const path = accountSecurityPath(surface);
  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  if (!(await allowAccountChanges(supabase, surface))) redirect(path + "?err=not_authorized");

  let targets = sessionIds;
  if (targets === null) {
    const { data, error } = await supabase.rpc("api_list_my_sessions");
    if (error) {
      redirect(`${path}?err=${encodeURIComponent(publicErrorCode(error.message))}`);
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
      redirect(`${path}?err=${encodeURIComponent(publicErrorCode(error.message))}`);
    }
    revoked += Number((data as Revoked | null)?.revoked ?? 0);
  }

  revalidatePath(path);
  redirect(
    `${path}?ok=${sessionIds === null ? "others" : "one"}&n=${revoked}`,
  );
}

export async function revokeAccountSession(surface: AccountSurface, formData: FormData) {
  const id = String(formData.get("sessionId") ?? "").trim();
  await revokeTargets(id ? [id] : [], surface);
}

export async function revokeOtherAccountSessions(surface: AccountSurface) {
  await revokeTargets(null, surface);
}

export async function changeAccountPassword(surface: AccountSurface, formData: FormData) {
  const path = accountSecurityPath(surface);
  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  if (!(await allowAccountChanges(supabase, surface))) redirect(path + "?err=not_authorized");

  const currentPassword = String(formData.get("currentPassword") ?? "");
  const newPassword = String(formData.get("newPassword") ?? "");
  const confirmPassword = String(formData.get("confirmPassword") ?? "");

  if (!currentPassword || !newPassword) {
    redirect(path + "?err=invalid_argument");
  }
  if (newPassword.length < 10) {
    redirect(path + "?err=password_too_short");
  }
  if (newPassword !== confirmPassword) {
    redirect(path + "?err=password_mismatch");
  }

  const verifyRes = await supabase.rpc("api_verify_password", {
    p_password: currentPassword,
  });

  if (verifyRes.error || verifyRes.data !== true) {
    redirect(path + "?err=step_up_required");
  }

  const { error: updateErr } = await supabase.auth.updateUser({
    password: newPassword,
  });

  if (updateErr) {
    redirect(`${path}?err=${encodeURIComponent(publicErrorCode(updateErr.message))}`);
  }

  revalidatePath(path);
  redirect(path + "?ok=password");
}
