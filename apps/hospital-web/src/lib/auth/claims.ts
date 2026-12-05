import type { SupabaseClient } from "@supabase/supabase-js";

export type Claims = { role?: string; status?: string; permVersion?: number; aal?: string };

/** Use verified JWT claims for role-dependent presentation. The RPC checks authority on every act. */
export async function serverClaims(supabase: SupabaseClient): Promise<Claims> {
  const { data, error } = await supabase.auth.getClaims();
  if (error || !data?.claims) return {};
  const token = data.claims;
  return { role: token.app_metadata?.role, status: token.app_metadata?.status,
    permVersion: token.app_metadata?.perm_version, aal: token.aal };
}
