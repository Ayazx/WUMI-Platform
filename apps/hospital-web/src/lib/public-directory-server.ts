import "server-only";
import { createHash } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { headers } from "next/headers";
import { supabaseEnv } from "@/lib/supabase/client";
import { clientIpFrom } from "@/lib/public-directory.mjs";

export const DIRECTORY_BASE_URL = (process.env.NEXT_PUBLIC_APP_URL ?? "https://app.wumihealth.com").replace(/\/+$/, "");

/** A signed-out client: public pages never read or forward the visitor's session. */
function anonClient() {
  const { url, key } = supabaseEnv();
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
}

/** sha256(client IP + daily salt): the database never sees an IP, and the key rotates every day (contract §3.4). */
async function clientKey(): Promise<string> {
  const h = await headers();
  const ip = clientIpFrom(h.get("x-forwarded-for"), h.get("x-real-ip"));
  const day = new Date().toISOString().slice(0, 10);
  return createHash("sha256").update(`${ip}|${process.env.PUBLIC_DIRECTORY_RATE_SALT ?? ""}|${day}`).digest("hex");
}

export type PublicResult<T> = { data: T; code: null } | { data: null; code: string };

/** Call one of the anon directory RPCs. Refusal codes come back as `code`; nothing is logged. */
export async function callPublicDirectory<T>(
  fn: string, args: Record<string, unknown>, withClientKey = true,
): Promise<PublicResult<T>> {
  try {
    const { data, error } = await anonClient().rpc(fn, withClientKey ? { ...args, p_client_key: await clientKey() } : args);
    if (error) return { data: null, code: /^[a-z_]+$/.test(error.message) ? error.message : "request_failed" };
    return { data: data as T, code: null };
  } catch {
    return { data: null, code: "network_unavailable" };
  }
}
