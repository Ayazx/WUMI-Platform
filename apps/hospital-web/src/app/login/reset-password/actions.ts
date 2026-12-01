"use server";

import { redirect } from "next/navigation";
import { isUnreachable, refusal } from "@/lib/errors";
import { createServerSupabase } from "@/lib/supabase/server";

export type ResetPasswordState = { error: string | null };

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

  const supabase = await createServerSupabase();
  const { error } = await supabase.auth.updateUser({ password });

  if (error) {
    if (isUnreachable(error.message)) {
      return { error: refusal(error.message) };
    }
    if (/session|token|expired|not authenticated/i.test(error.message)) {
      return {
        error:
          "Your reset link has expired or is no longer valid. Request a new password reset link.",
      };
    }
    return { error: refusal(error.message) };
  }

  redirect("/login?ok=password_reset");
}
