"use server";

import { publicErrorCode } from "@/lib/errors";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createServerSupabase } from "@/lib/supabase/server";

type Revoked = { revoked?: number };

/**
 * Signs a set of sessions out. `null` means "every session except this device" — the RPC only knows
 * "one" and "all", and "all" includes the device you are standing at, so the caller's own session id
 * is dropped from the list rather than being revoked by a button that says "others".
 *
 * The count the RPC returns is what the page reports. A revoke that matched nothing is not success.
 */
async function revoke(sessionIds: string[] | null) {
  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect(`/sessions?err=${encodeURIComponent("not_authenticated")}`);

  let targets = sessionIds;
  if (targets === null) {
    const { data, error } = await supabase.rpc("api_list_my_sessions");
    if (error) redirect(`/sessions?err=${encodeURIComponent(publicErrorCode(error.message))}`);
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
    if (error) redirect(`/sessions?err=${encodeURIComponent(publicErrorCode(error.message))}`);
    revoked += Number((data as Revoked | null)?.revoked ?? 0);
  }

  revalidatePath("/sessions");
  redirect(`/sessions?ok=${sessionIds === null ? "others" : "one"}&n=${revoked}`);
}

export async function revokeSession(formData: FormData) {
  const id = String(formData.get("sessionId") ?? "");
  await revoke(id ? [id] : []);
}

export async function revokeOtherSessions() {
  await revoke(null);
}
