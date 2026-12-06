import { createHash } from "node:crypto";
import { headers } from "next/headers";

/**
 * The anonymous rate-limit key for public directory reads (WAVE13-CONTRACTS §3.4):
 * sha256(first x-forwarded-for hop + PUBLIC_DIRECTORY_RATE_SALT + UTC date), the same recipe as
 * Track 4's directory pages. The raw IP never leaves this server.
 */
export async function publicClientKey(): Promise<string> {
  const h = await headers();
  const ip = (h.get("x-forwarded-for") ?? "").split(",")[0].trim() || h.get("x-real-ip") || "unknown";
  const day = new Date().toISOString().slice(0, 10);
  return createHash("sha256").update(`${ip}${process.env.PUBLIC_DIRECTORY_RATE_SALT ?? ""}${day}`).digest("hex");
}
