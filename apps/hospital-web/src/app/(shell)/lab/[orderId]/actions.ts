"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createServerSupabase } from "@/lib/supabase/server";

/** Saves every entered value for one report. Blank inputs are skipped, not zeroed. */
export async function saveResults(formData: FormData) {
  const orderId = String(formData.get("orderId") ?? "");
  const reportId = String(formData.get("reportId") ?? "");
  const supabase = await createServerSupabase();

  const rows: Array<Record<string, unknown>> = [];
  for (const [key, raw] of formData.entries()) {
    if (!key.startsWith("v:")) continue;
    const value = String(raw).trim();
    if (value === "") continue;
    const [, system, code, display, unit, low, high] = key.split("|");
    rows.push({
      p_service_request_id: orderId,
      p_diagnostic_report_id: reportId,
      p_code_system: system,
      p_code: code,
      p_code_display: display ? decodeURIComponent(display) : null,
      p_value_type: "quantity",
      p_value_quantity: Number(value),
      p_unit: unit || null,
      // Without a range the database cannot flag an abnormal value, so an unremarkable-looking
      // 9.1 g/dL would be stored as unremarkable. The page carries the prefilled range in the key.
      p_range_low: low ? Number(low) : null,
      p_range_high: high ? Number(high) : null,
      p_range_unit: low || high ? unit || null : null,
    });
  }

  for (const row of rows) {
    const { error } = await supabase.rpc("api_upsert_result_observation", row);
    if (error) {
      redirect(
        `/lab/${orderId}?err=${encodeURIComponent(error.message)}`,
      );
    }
  }

  revalidatePath(`/lab/${orderId}`);
  redirect(`/lab/${orderId}?ok=${rows.length}`);
}

/** Signs and releases the report. Human authorisation stays explicit. */
export async function releaseReport(formData: FormData) {
  const orderId = String(formData.get("orderId") ?? "");
  const reportId = String(formData.get("reportId") ?? "");
  const supabase = await createServerSupabase();

  const { error } = await supabase.rpc("publish_report", {
    p_diagnostic_report_id: reportId,
    p_stepup_password: String(formData.get("stepupPassword") ?? ""),
  });
  if (error) {
    redirect(`/lab/${orderId}?err=${encodeURIComponent(error.message)}`);
  }

  revalidatePath("/lab");
  redirect(`/lab?ok=released`);
}
