import { createClient } from "@supabase/supabase-js";
import { createWhatsAppHandlers, readWhatsAppSettings } from "./adapter";

export function resolveWhatsAppRuntime() {
  const settings = readWhatsAppSettings();
  const url = process.env.WUMI_WHATSAPP_SUPABASE_URL;
  const credential = process.env.WUMI_WHATSAPP_DATABASE_KEY;
  if (!settings || !url || !credential) return null;
  const client = createClient(url, credential, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  return createWhatsAppHandlers(settings, async (name, args) => {
    const { data, error } = await client.rpc(name, args);
    if (error) throw new Error("WhatsApp persistence unavailable");
    return data;
  });
}

export function unavailableWhatsApp() {
  return new Response(null, { status: 404, headers: { "cache-control": "no-store" } });
}
