"use server";

import { redirect } from "next/navigation";
import { isUnreachable, refusal } from "@/lib/errors";
import { createAuthSupabase } from "@/lib/supabase/server";

export type ResetPasswordState = { error: string | null; recoveryLinkInvalid?: boolean };

export async function updatePassword(
  _prev: ResetPasswordState,
  formData: FormData,
): Promise<ResetPasswordState> {
  const password = String(formData.get("password") ?? "");
  const confirmPassword = String(formData.get("confirmPassword") ?? "");

  if (password.length < 12) {
    return { error: "Password must be at least 12 characters long." };
  }

  if (password !== confirmPassword) {
    return { error: "Passwords do not match." };
  }

  const supabase = await createAuthSupabase();
  const recoveryCode = String(formData.get("recoveryCode") ?? "").trim();
  const invalidLink = { recoveryLinkInvalid: true, error: "Request a new password reset link and open it in the same browser." };
  if (!recoveryCode) return invalidLink;
  const flowId = String(formData.get("flowId") ?? "").trim();
  const exchange = await supabase.auth.exchangeCodeForSession(recoveryCode, flowId ? { flowId } : undefined);
  if (exchange.error || !exchange.data.session || !("redirectType" in exchange.data) || exchange.data.redirectType !== "recovery") {
    if (isUnreachable(exchange.error?.message)) return { error: refusal(exchange.error?.message) };
    return invalidLink;
  }
  const { error } = await supabase.auth.updateUser({ password });

  if (error) {
    if (isUnreachable(error.message)) {
      return { error: refusal(error.message) };
    }
    if (/session|token|expired|not authenticated/i.test(error.message)) {
      return {
        recoveryLinkInvalid: true,
        error:
          "Your reset link has expired or is no longer valid. Request a new password reset link.",
      };
    }
    return { error: refusal(error.message) };
  }

  await supabase.auth.signOut({ scope: "local" });
  redirect("/login?ok=password_reset");
}
