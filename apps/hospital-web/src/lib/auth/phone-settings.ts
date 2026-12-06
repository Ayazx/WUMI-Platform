import { supabaseEnv } from "../supabase/client";

export async function verifiedPhoneChangesEnabled(): Promise<boolean> {
  if (process.env.WUMI_SMS_CHANGES_ENABLED !== "true") return false;
  const { url, key } = supabaseEnv();
  try {
    const response = await fetch(new URL("/auth/v1/settings", url), {
      headers: { apikey: key }, cache: "no-store", signal: AbortSignal.timeout(4000),
    });
    if (!response.ok) return false;
    const settings = await response.json();
    return settings.external?.phone === true && settings.phone_autoconfirm === false &&
      typeof settings.sms_provider === "string" && settings.sms_provider.length > 0;
  } catch {
    return false;
  }
}
