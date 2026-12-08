"use server";

import { createServerSupabase } from "@/lib/supabase/server";

export async function enrollAuthenticator() {
  const client = await createServerSupabase();
  // An abandoned setup leaves an unverified factor; GoTrue then refuses a new one (mfa_factor_name_conflict).
  const factors = await client.auth.mfa.listFactors();
  for (const stale of factors.data?.all.filter(f => f.factor_type === "totp" && f.status === "unverified") ?? []) {
    await client.auth.mfa.unenroll({ factorId: stale.id });
  }
  const { data, error } = await client.auth.mfa.enroll({ factorType: "totp", issuer: "Wumi Health" });
  if (error || !data?.totp?.secret) return { setup: null, error: "Authenticator setup could not begin." };
  return { setup: { id: data.id, secret: data.totp.secret }, error: null };
}

export async function finishAuthenticator(factorId: string, operation: "cancel" | "verify", code: string) {
  const client = await createServerSupabase();
  const factors = await client.auth.mfa.listFactors();
  const pending = factors.data?.all.find(f => f.id === factorId && f.factor_type === "totp" && f.status === "unverified");
  if (!pending || factors.error) return { error: "This setup is no longer pending." };
  if (operation === "cancel") {
    const result = await client.auth.mfa.unenroll({ factorId });
    return { error: result.error ? "Authenticator setup could not be cancelled." : null };
  }
  if (operation !== "verify" || !/^\d{6}$/.test(code)) return { error: "Enter six digits from your authenticator." };
  const result = await client.auth.mfa.challengeAndVerify({ factorId, code });
  return { error: result.error ? "The authenticator code could not be verified." : null };
}
