import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { authCookieOptions, RETURN_COOKIE, sessionGate } from "@/lib/auth/session";
import { workstationRetryPath } from "@/lib/workstation-retry";
import { isPublicDirectoryPath } from "@/lib/public-directory.mjs";

const publicPages = new Set(["/login", "/login/mfa", "/login/forgot-password", "/login/reset-password", "/register", "/auth/signout", "/unavailable", "/api/demo/totp", "/api/integrations/whatsapp", "/api/integrations/whatsapp/dispatch", "/sitemap.xml", "/robots.txt"]);

export async function middleware(request: NextRequest) {
  const path = request.nextUrl.pathname.replace(/\/$/, "") || "/";
  if (publicPages.has(path) && path !== "/login") return NextResponse.next({ request });
  // Wave 13: the public directory and join pages are signed-out pages (prefix match, contract §5).
  if (isPublicDirectoryPath(path)) return NextResponse.next({ request });
  const isApi = path.startsWith("/api/");
  let response = NextResponse.next({ request });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const userAgent = request.headers.get("user-agent");
  const client = url && key ? createServerClient(url, key, {
    cookieOptions: authCookieOptions(),
    ...(userAgent ? { global: { headers: { "User-Agent": userAgent } } } : {}),
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (changes) => {
        for (const { name, value } of changes) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of changes) response.cookies.set(name, value, { ...options, ...authCookieOptions() });
      },
    },
  }) : null;
  const gate = client ? await sessionGate(client) : "unavailable";
  response.headers.set("Cache-Control", "private, no-store");
  if (gate === "allowed" && path !== "/login") return response;
  if (path === "/login" && (gate === "signed_out" || gate === "unavailable")) return response;
  const next = request.nextUrl.clone();
  next.search = "";
  next.pathname = gate === "allowed" ? workstationRetryPath(request.cookies.get(RETURN_COOKIE)?.value)
    : gate === "mfa" ? "/login/mfa" : gate === "unavailable" ? "/unavailable" : "/login";
  const result = isApi ? NextResponse.json({ data: null, error: {
    code: gate === "mfa" ? "mfa_required" : gate === "unavailable" ? "authentication_unavailable" : "not_authenticated",
    message: gate === "mfa" ? "Verify your authenticator to continue." : gate === "unavailable" ? "Authentication is unavailable." : "Sign in to continue.",
  } }, { status: gate === "mfa" ? 403 : gate === "unavailable" ? 503 : 401, headers: { "Cache-Control": "private, no-store" } })
    : NextResponse.redirect(next, { status: 303 });
  result.headers.set("Cache-Control", "private, no-store");
  for (const change of response.cookies.getAll()) result.cookies.set(change);
  if (!isApi && request.method === "GET" && !publicPages.has(path) && gate !== "allowed") {
    const target = workstationRetryPath(path);
    result.cookies.set(RETURN_COOKIE, target, { ...authCookieOptions(), maxAge: 600 });
  } else if (gate === "allowed") result.cookies.delete(RETURN_COOKIE);
  return result;
}

export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|ico|webp|css|js|map)$).*)"] };
