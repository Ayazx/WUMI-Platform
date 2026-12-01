import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { isUnreachable } from "@/lib/errors";

/**
 * Refreshes the Supabase session on every navigation and keeps unauthenticated
 * users out of the workstation routes.
 */
export async function middleware(request: NextRequest) {
  let response = NextResponse.next({ request });

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return response;

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (cookiesToSet) => {
        cookiesToSet.forEach(({ name, value }) =>
          request.cookies.set(name, value),
        );
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options),
        );
      },
    },
  });

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  const path = request.nextUrl.pathname;
  const isPublic =
    path.startsWith("/login") ||
    path.startsWith("/register") ||
    path.startsWith("/auth") ||
    path.startsWith("/unavailable");
  const isApi = path.startsWith("/api/");

  // API routes return JSON status codes (401/403/503) instead of HTML login/MFA redirects.
  if (isApi) {
    return response;
  }

  // A dead server is not a signed-out user. Without this, an outage sent every desk to the sign-in
  // page, where their correct password failed too — which teaches staff that the app is broken
  // rather than the network. The session is still in its cookie; only the check could not run.
  if (!user && !isPublic && isUnreachable(authError?.message)) {
    const redirect = request.nextUrl.clone();
    redirect.pathname = "/unavailable";
    return NextResponse.redirect(redirect);
  }

  // Staff accounts with an enrolled authenticator must reach aal2 before any
  // authenticated screen renders. The server action redirects here; this keeps a
  // manually-typed URL from slipping through.
  if (user && !isPublic) {
    const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    if (aal?.nextLevel === "aal2" && aal.currentLevel !== "aal2") {
      const redirect = request.nextUrl.clone();
      redirect.pathname = "/login/mfa";
      return NextResponse.redirect(redirect);
    }
  }

  if (!user && !isPublic) {
    const redirect = request.nextUrl.clone();
    redirect.pathname = "/login";
    return NextResponse.redirect(redirect);
  }

  if (user && path === "/login") {
    const redirect = request.nextUrl.clone();
    redirect.pathname = "/";
    return NextResponse.redirect(redirect);
  }

  return response;
}

export const config = {
  matcher: [
    "/((?!_next|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|ico|webp|css|js|map)$).*)",
  ],
};
