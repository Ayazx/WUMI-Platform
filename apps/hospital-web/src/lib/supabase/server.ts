import { createServerClient } from "@supabase/ssr";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { cache } from "react";
import { authCookieOptions, sessionGate } from "@/lib/auth/session";
import { supabaseEnv } from "./client";

/** Authentication and recovery endpoints may need a client before sign-in is complete. */
export async function createAuthSupabase() {
  // Supabase checks the session clock as soon as the server client starts.
  await connection();
  const { url, key } = supabaseEnv();
  const cookieStore = await cookies();
  // Sign-in runs on the server, so pass the browser's agent on or every device is recorded as "node".
  const userAgent = (await headers()).get("user-agent");
  return createServerClient(url, key, {
    cookieOptions: authCookieOptions(),
    ...(userAgent ? { global: { headers: { "User-Agent": userAgent } } } : {}),
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (changes) => {
        try {
          for (const { name, value, options } of changes) cookieStore.set(name, value, { ...options, ...authCookieOptions() });
        } catch {
          // Middleware refreshes cookies when a Server Component cannot write its response.
        }
      },
    },
  });
}

/** Clinical reads and actions independently require a verified, sufficiently assured session. */
export const createServerSupabase = cache(async () => {
  const client = await createAuthSupabase();
  const gate = await sessionGate(client);
  if (gate === "signed_out") redirect("/login");
  if (gate === "mfa") redirect("/login/mfa");
  if (gate === "unavailable") redirect("/unavailable");
  return client;
});
