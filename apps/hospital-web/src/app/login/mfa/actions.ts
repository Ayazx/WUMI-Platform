"use server";

import { finishSignIn } from "@/lib/auth/finish-sign-in";

import { refusal } from "@/lib/errors";
import { createAuthSupabase } from "@/lib/supabase/server";

export type MfaState = { error: string | null };

export async function verifyTotp(
  _prev: MfaState,
  formData: FormData,
): Promise<MfaState> {
  const code = String(formData.get("code") ?? "").replace(/\D/g, "");
  if (code.length !== 6) return { error: "Enter the 6-digit code." };

  const supabase = await createAuthSupabase();

  const { data: list, error: listError } =
    await supabase.auth.mfa.listFactors();
  if (listError) return { error: refusal(listError.message) };

  const verified = list?.totp?.filter(f => f.status === "verified") ?? [];
  const chosen = formData.get("factorId");
  const factor = chosen ? verified.find(f => f.id === chosen) : verified[0];
  if (!factor) return { error: "Select an authenticator enrolled for this account." };

  const { error } = await supabase.auth.mfa.challengeAndVerify({
    factorId: factor.id,
    code,
  });
  if (error) return { error: "That code is not valid. Try the next one." };

  return finishSignIn("/");
}
