import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { supabaseEnv } from "./client";

/**
 * Server client — server components, route handlers, server actions.
 * Session lives in httpOnly cookies so the workstation app can render
 * role-scoped screens on the server without shipping tokens to the browser.
 */
export async function createServerSupabase() {
  const { url, key } = supabaseEnv();
  const cookieStore = await cookies();

  return createServerClient(url, key, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (cookiesToSet) => {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options),
          );
        } catch {
          // Server components cannot set cookies; middleware refreshes the session.
        }
      },
    },
  });
}
