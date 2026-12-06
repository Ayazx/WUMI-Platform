"use server";

import { redirect } from "next/navigation";
import { refusal } from "@/lib/errors";
import { createAuthSupabase } from "@/lib/supabase/server";

export type RegisterState = {
  error: string | null;
  needsVerification?: boolean;
};

const APP_URL = (
  process.env.NEXT_PUBLIC_APP_URL ?? "https://app.wumihealth.com"
).replace(/\/+$/, "");

export async function registerPatient(
  _prev: RegisterState,
  formData: FormData,
): Promise<RegisterState> {
  const fullName = String(formData.get("fullName") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");

  if (!fullName) {
    return { error: "Enter your full name." };
  }
  if (!email || !email.includes("@")) {
    return { error: "Enter a valid email address." };
  }
  if (password.length < 12) {
    return { error: "Password must be at least 12 characters long." };
  }

  const supabase = await createAuthSupabase();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: {
        display_name: fullName,
        full_name: fullName,
      },
      emailRedirectTo: `${APP_URL}/login?ok=registered&next=/patient/welcome`,
    },
  });

  if (error) {
    return { error: refusal(error.message) };
  }

  if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
    return {
      error: "This email is already registered. Please sign in with your password or recover your account.",
    };
  }

  if (data.session) {
    redirect("/patient/welcome");
  }

  return { error: null, needsVerification: true };
}
