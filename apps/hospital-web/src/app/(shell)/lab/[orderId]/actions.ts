"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createServerSupabase } from "@/lib/supabase/server";
import { buildObservations, parseResultField } from "@/lib/lab-observations.mjs";

/**
 * Saves every entered value for one report. Blank inputs are skipped, not zeroed.
 *
 * Clinical safety: the reference range and display name are re-read from the database here.
 * The browser's hidden field carrying low/high/display is treated as untrusted input — a client
 * must not be able to make an abnormal result look normal by editing a form key.
 */
export async function saveResults(formData: FormData) {
  const orderId = String(formData.get("orderId") ?? "");
  let reportId = String(formData.get("reportId") ?? "");
  const supabase = await createServerSupabase();

  const detail = await supabase.rpc("api_get_lab_order_detail", { p_order_id: orderId });
  if (detail.error || !detail.data) {
    redirect(`/lab/${orderId}?err=${encodeURIComponent(detail.error?.message ?? "Order not visible")}`);
  }
  const sex = (detail.data as { patient_sex?: string | null }).patient_sex ?? null;

  if (!reportId) {
    const report = await supabase.rpc("api_get_or_create_lab_diagnostic_report", {
      p_service_request_id: orderId,
    });
    if (report.error || !report.data) {
      redirect(`/lab/${orderId}?err=${encodeURIComponent(report.error?.message ?? "Report could not be created")}`);
    }
    reportId = String(report.data);
  }

  const entries = [...formData.entries()];
  const codes = [...new Set(parseResultField(entries).map((f) => f.code))];
  const [{ data: catalog }, { data: codeRows }] = await Promise.all([
    codes.length
      ? supabase.from("analyte_reference_catalog")
          .select("loinc_code, unit, sex, normal_low, normal_high").in("loinc_code", codes)
      : Promise.resolve({ data: [] as unknown[] }),
    codes.length
      ? supabase.from("codes").select("code, display").eq("system", "http://loinc.org").in("code", codes)
      : Promise.resolve({ data: [] as unknown[] }),
  ]);
  const displays = Object.fromEntries(
    ((codeRows ?? []) as { code: string; display: string }[]).map((c) => [c.code, c.display]),
  );

  const { rows, errors } = buildObservations(entries, {
    orderId, reportId, sex, catalog: catalog ?? [], displays,
  });
  if (errors.length) {
    redirect(`/lab/${orderId}?err=${encodeURIComponent(errors.join(" · "))}`);
  }

  for (const row of rows) {
    const { error } = await supabase.rpc("api_upsert_result_observation", row);
    if (error) {
      redirect(`/lab/${orderId}?err=${encodeURIComponent(error.message)}`);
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

/** Places a claimed lab order on hold (e.g. awaiting specimen clarification). */
export async function holdLabOrder(formData: FormData) {
  const orderId = String(formData.get("orderId") ?? "").trim();
  const supabase = await createServerSupabase();

  const { error } = await supabase.rpc("api_hold_service_request", {
    p_service_request_id: orderId,
  });
  if (error) {
    redirect(`/lab/${orderId}?err=${encodeURIComponent(error.message)}`);
  }

  revalidatePath("/lab");
  revalidatePath(`/lab/${orderId}`);
  redirect("/lab?ok=held");
}

/** Rejects a claimed lab order with a required clinical reason (min 10 chars). */
export async function rejectLabOrder(formData: FormData) {
  const orderId = String(formData.get("orderId") ?? "").trim();
  const reason = String(formData.get("reason") ?? "").trim();
  if (reason.length < 10) {
    redirect(`/lab/${orderId}?err=reason_required`);
  }

  const supabase = await createServerSupabase();
  const { error } = await supabase.rpc("api_reject_service_request", {
    p_service_request_id: orderId,
    p_reason: reason,
  });
  if (error) {
    redirect(`/lab/${orderId}?err=${encodeURIComponent(error.message)}`);
  }

  revalidatePath("/lab");
  revalidatePath(`/lab/${orderId}`);
  redirect("/lab?ok=rejected");
}
