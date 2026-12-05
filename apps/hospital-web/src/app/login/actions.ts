"use server";

import { finishSignIn } from "@/lib/auth/finish-sign-in";

import { redirect } from "next/navigation";
import { serverClaims } from "@/lib/auth/claims";
import { refusal } from "@/lib/errors";
import { createAuthSupabase } from "@/lib/supabase/server";

export type SignInState = { error: string | null };

export async function signIn(
  _prev: SignInState,
  formData: FormData,
): Promise<SignInState> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");

  if (!email || !password) return { error: "Email and password are required." };

  const supabase = await createAuthSupabase();
  const { error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });

  if (error) return { error: refusal(error.message) };

  const [{ data: aal }, { data: factors }, claims] = await Promise.all([
    supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
    supabase.auth.mfa.listFactors(),
    serverClaims(supabase),
  ]);

  const hasVerifiedTotp = Boolean(
    factors?.totp?.some((factor) => factor.status === "verified"),
  );

  // Staff accounts with an enrolled authenticator must verify Step 2 before clinical routes open.
  if (
    (hasVerifiedTotp && aal?.currentLevel !== "aal2") ||
    (aal?.nextLevel === "aal2" && aal.nextLevel !== aal.currentLevel)
  ) {
    redirect("/login/mfa");
  }

  // Patients without a staff MFA factor land directly in the patient portal.
  if (!hasVerifiedTotp && claims.role === "patient") {
    return finishSignIn("/patient");
  }

  return finishSignIn("/");
}
