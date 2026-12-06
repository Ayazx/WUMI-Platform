import { connection } from "next/server";
import { isDemoTotpEnabled } from "@/lib/demo-totp";
import { createAuthSupabase } from "@/lib/supabase/server";
import { MfaForm } from "./mfa-form";

export const instant = false;

export default async function MfaPage() {
  await connection();
  const client = await createAuthSupabase();
  const { data } = await client.auth.mfa.listFactors();
  const factors = (data?.totp ?? []).filter(factor => factor.status === "verified")
    .map((factor, index) => ({ id: factor.id, label: factor.friendly_name?.trim() || `Authenticator ${index + 1}` }));
  return <MfaForm demo={isDemoTotpEnabled() && factors.length <= 1} factors={factors} />;
}
