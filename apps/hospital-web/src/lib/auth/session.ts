import type { SupabaseClient } from "@supabase/supabase-js";

export type SessionGate = "allowed" | "signed_out" | "mfa" | "unavailable";
export const RETURN_COOKIE = "wumi_signin_return";
export const authCookieOptions = () => ({
  path: "/", httpOnly: true, sameSite: "lax" as const, secure: process.env.NODE_ENV === "production",
});

function authErrorGate(error: { status?: number; name?: string } | null): SessionGate {
  if (!error || error.name === "AuthSessionMissingError" || [400, 401, 403].includes(error.status ?? 0)) return "signed_out";
  return "unavailable";
}

/** Verify both the signed token and the user's live enrollment, including on API and action requests. */
export async function sessionGate(client: SupabaseClient): Promise<SessionGate> {
  const gate = await sessionCheck(client);
  return gate === "enroll" ? "allowed" : gate;
}

/**
 * sessionGate plus one more answer for the middleware: "enroll" when an active staff account has no
 * verified authenticator yet (Matrix D22). The role claim only makes the rule stricter, never looser.
 */
export async function sessionCheck(client: SupabaseClient): Promise<SessionGate | "enroll"> {
  try {
    const session = await client.auth.getSession();
    if (session.error || !session.data.session) return authErrorGate(session.error);
    const token = session.data.session.access_token;
    const [identity, verified] = await Promise.all([client.auth.getUser(token), client.auth.getClaims(token)]);
    if (identity.error || verified.error) return authErrorGate(identity.error ?? verified.error);
    const user = identity.data.user;
    const claims = verified.data?.claims;
    if (!user || !claims || claims.sub !== user.id) return "signed_out";
    const hasFactor = user.factors?.some(factor => factor.status === "verified");
    if (hasFactor && claims.aal !== "aal2") return "mfa";
    const meta = claims.app_metadata as { role?: unknown; status?: unknown } | undefined;
    if (!hasFactor && typeof meta?.role === "string" && meta.role !== "patient" && meta.status === "active") return "enroll";
    return "allowed";
  } catch {
    return "unavailable";
  }
}
