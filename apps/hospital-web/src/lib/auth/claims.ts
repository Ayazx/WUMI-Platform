import type { SupabaseClient } from "@supabase/supabase-js";

export type Claims = {
  role?: string;
  status?: string;
  permVersion?: number;
  aal?: string;
};

/**
 * The custom access-token hook injects role/status/perm_version into the JWT,
 * not into the stored user record — so read them from the access token.
 * The session is already server-verified by middleware; this is decoding only.
 */
export async function serverClaims(supabase: SupabaseClient): Promise<Claims> {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session?.access_token) return {};

  try {
    const payload = session.access_token.split(".")[1];
    const json = JSON.parse(
      Buffer.from(payload.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString(),
    );
    return {
      role: json.app_metadata?.role,
      status: json.app_metadata?.status,
      permVersion: json.app_metadata?.perm_version,
      aal: json.aal,
    };
  } catch {
    return {};
  }
}
