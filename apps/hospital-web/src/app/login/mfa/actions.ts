"use server";

import { redirect } from "next/navigation";
import { refusal } from "@/lib/errors";
import { createServerSupabase } from "@/lib/supabase/server";

export type MfaState = { error: string | null };

export async function verifyTotp(
  _prev: MfaState,
  formData: FormData,
): Promise<MfaState> {
  const code = String(formData.get("code") ?? "").replace(/\D/g, "");
  if (code.length !== 6) return { error: "Enter the 6-digit code." };

  const supabase = await createServerSupabase();

  const { data: list, error: listError } =
    await supabase.auth.mfa.listFactors();
  if (listError) return { error: refusal(listError.message) };

  const factor = list?.totp?.find((f) => f.status === "verified");
  if (!factor) return { error: "No authenticator is enrolled for this account." };

  const { error } = await supabase.auth.mfa.challengeAndVerify({
    factorId: factor.id,
    code,
  });
  if (error) return { error: "That code is not valid. Try the next one." };

  redirect("/");
}
