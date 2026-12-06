import { NextResponse, type NextRequest } from "next/server";
import { ACTIVE_ORG_COOKIE, CONTEXT_COOKIES } from "@/lib/facility-context";
import { createAuthSupabase } from "@/lib/supabase/server";
import { RETURN_COOKIE } from "@/lib/auth/session";
import { belongsToAuthProject } from "@/lib/auth/signout";

export async function POST(request: NextRequest) {
  const origin = request.headers.get("origin");
  const publicOrigin = process.env.NEXT_PUBLIC_APP_URL ? new URL(process.env.NEXT_PUBLIC_APP_URL).origin : null;
  // Browsers attest same-origin navigation even when the reverse proxy rewrites Host.
  const site = request.headers.get("sec-fetch-site");
  if (site === "cross-site" || (site !== "same-origin" && origin && origin !== request.nextUrl.origin && origin !== publicOrigin)) {
    return new NextResponse(null, { status: 403, headers: { "Cache-Control": "no-store" } });
  }
  let revoked = false;
  try {
    const client = await createAuthSupabase();
    const result = await client.auth.signOut({ scope: "local" });
    revoked = !result.error;
  } catch {
    // Remove all local credentials even when the authentication provider is unavailable.
  }
  const response = new NextResponse(null, {
    status: 303,
    headers: {
      Location: revoked ? "/login" : "/login?ok=local_signout",
      "Cache-Control": "private, no-store",
    },
  });
  for (const name of [ACTIVE_ORG_COOKIE, RETURN_COOKIE, ...CONTEXT_COOKIES]) response.cookies.delete(name);
  for (const { name } of request.cookies.getAll()) {
    if (belongsToAuthProject(name, process.env.NEXT_PUBLIC_SUPABASE_URL)) response.cookies.delete(name);
  }
  return response;
}
