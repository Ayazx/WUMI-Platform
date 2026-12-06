import { NextResponse } from "next/server";
import { evaluateMetaWhatsAppReadiness } from "@/lib/meta-whatsapp-readiness";

/**
 * Zero-secret, fail-closed Meta WhatsApp & Calling API readiness health probe.
 * Returns only boolean readiness flags and missing env key names (never secret values).
 */
export async function GET() {
  const report = evaluateMetaWhatsAppReadiness({
    WHATSAPP_ENABLED: process.env.WHATSAPP_ENABLED,
    META_WA_ACCESS_TOKEN: process.env.META_WA_ACCESS_TOKEN,
    META_WA_PHONE_NUMBER_ID: process.env.META_WA_PHONE_NUMBER_ID,
    META_WA_VERIFY_TOKEN: process.env.META_WA_VERIFY_TOKEN,
    META_WA_APP_SECRET: process.env.META_WA_APP_SECRET,
    META_WA_CALLING_ENABLED: process.env.META_WA_CALLING_ENABLED,
  });

  return NextResponse.json(report, {
    status: report.mode === "misconfigured_fail_closed" ? 503 : 200,
    headers: { "Cache-Control": "no-store" },
  });
}
