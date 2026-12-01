"use server";

import { isUnreachable, refusal } from "@/lib/errors";
import { createServerSupabase } from "@/lib/supabase/server";

export type ForgotPasswordState = {
  submitted: boolean;
  error: string | null;
};

const APP_URL = (
  process.env.NEXT_PUBLIC_APP_URL ?? "https://app.wumihealth.com"
).replace(/\/+$/, "");

export async function requestPasswordReset(
  _prev: ForgotPasswordState,
  formData: FormData,
): Promise<ForgotPasswordState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  if (!email || !email.includes("@")) {
    return { submitted: false, error: "Enter a valid email address." };
  }

  const supabase = await createServerSupabase();
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${APP_URL}/login/reset-password`,
  });

  if (error && isUnreachable(error.message)) {
    return { submitted: false, error: refusal(error.message) };
  }

  // Always return a non-enumerating confirmation regardless of account existence.
  return { submitted: true, error: null };
}
