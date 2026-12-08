"use server";

import { publicErrorCode } from "@/lib/errors";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createServerSupabase } from "@/lib/supabase/server";
import { canEditSavedResult, isLabObservationList, readLabReportContent, resolveOrderReport, type LabOrder } from "@/lib/lab-report";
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
  const requestedId = String(formData.get("reportId") ?? "");
  const supabase = await createServerSupabase();
  const detail = await supabase.rpc("api_get_lab_order_detail", { p_order_id: orderId });
  if (detail.error || !detail.data) {
    redirect(`/lab/${orderId}?err=${encodeURIComponent(detail.error?.message ? publicErrorCode(detail.error?.message) : "order_not_found")}`);
  }
  const order = detail.data as LabOrder;
  const report = await resolveOrderReport(supabase, order, orderId);
  if (report.error || report.final || order.status !== "active" || report.id !== requestedId) {
    redirect(`/lab/${orderId}?err=${encodeURIComponent(report.error ? publicErrorCode(report.error) : "report_changed")}`);
  }
  const entries = [...formData.entries()];
  const fields = parseResultField(entries);
  if (!fields.length) redirect(`/lab/${orderId}?err=lab_value_required`);
  const codes = [...new Set(fields.map((f) => f.code))];
  const { data: components, error: componentsError } = await supabase
    .from("panel_components")
    .select("component_system, component_code, default_unit, required_for_structured_release")
    .eq("panel_system", order.code_system)
    .eq("panel_code", order.code_code);
  if (componentsError || !Array.isArray(components)) {
    redirect(`/lab/${orderId}?err=report_data_unavailable`);
  }
  const requiresValidatedRanges = components.some(component => component.required_for_structured_release);
  if (fields.some(field => !components.some(component =>
    component.component_system === field.system && component.component_code === field.code
  ))) {
    redirect(`/lab/${orderId}?err=report_changed`);
  }
  const [{ data: catalog, error: rangeError }, { data: codeRows, error: nameError }] = await Promise.all([
    codes.length && !requiresValidatedRanges
      ? supabase.from("analyte_reference_catalog")
          .select("loinc_code, unit, sex, normal_low, normal_high").in("loinc_code", codes)
      : Promise.resolve({ data: [] as unknown[], error: null }),
    codes.length
      ? supabase.from("codes").select("code, display").eq("system", "http://loinc.org").in("code", codes)
      : Promise.resolve({ data: [] as unknown[], error: null }),
  ]);
  const catalogError = rangeError ?? nameError;
  if (catalogError) {
    redirect(`/lab/${orderId}?err=${encodeURIComponent(publicErrorCode(catalogError.message))}`);
  }
  const displays = Object.fromEntries(
    ((codeRows ?? []) as { code: string; display: string }[]).map((c) => [c.code, c.display]),
  );

  const { rows, errors } = buildObservations(entries, {
    orderId, reportId: report.id, sex: order.patient_sex, catalog: catalog ?? [], displays,
  });
  if (errors.length) {
    const code = errors.some(message => message.startsWith("Unit mismatch")) ? "unit_mismatch" : "invalid_lab_value";
    redirect(`/lab/${orderId}?err=${code}`);
  }

  let reportId = report.id;
  if (!reportId) {
    const created = await supabase.rpc("api_get_or_create_lab_diagnostic_report", {
      p_service_request_id: orderId,
    });
    if (created.error || typeof created.data !== "string" || !created.data.trim()) {
      redirect(`/lab/${orderId}?err=${encodeURIComponent(created.error?.message ? publicErrorCode(created.error?.message) : "report_lookup_unavailable")}`);
    }
    reportId = created.data;
  }
  const draft = await supabase.rpc("api_get_lab_result_draft", { p_diagnostic_report_id: reportId });
  if (draft.error || !isLabObservationList(draft.data)) {
    redirect(`/lab/${orderId}?err=${encodeURIComponent(draft.error?.message ? publicErrorCode(draft.error?.message) : "report_data_unavailable")}`);
  }
  const changes: Record<string, unknown>[] = [];
  for (const built of rows) {
    const row = { ...built, p_diagnostic_report_id: reportId } as Record<string, unknown>;
    const matches = draft.data.filter(prior => prior.code === row.p_code && (!prior.code_system || prior.code_system === row.p_code_system));
    const prior = matches[0];
    if (prior) {
      const kind = row.p_value_type === "codeable" ? "coded" : "quantity";
      if (!requestedId || matches.length !== 1 || !canEditSavedResult(prior, kind)) {
        redirect(`/lab/${orderId}?err=report_changed`);
      }
      if (kind === "quantity") {
        if (prior.unit !== row.p_unit) redirect(`/lab/${orderId}?err=report_changed`);
        if (Number(prior.value_quantity) === row.p_value_quantity) continue;
        row.p_range_low = prior.range_low ?? null;
        row.p_range_high = prior.range_high ?? null;
        row.p_range_unit = prior.range_unit ?? null;
      } else if (prior.value_codeable_system === row.p_value_codeable_system && prior.value_codeable_code === row.p_value_codeable_code) {
        continue;
      }
      row.p_code_display = prior.code_display ?? row.p_code_display;
    }
    if (!prior && row.p_value_type === "quantity") {
      const definition = components.find(component =>
        component.component_system === row.p_code_system && component.component_code === row.p_code
      );
      if (!definition || (definition.default_unit ?? null) !== row.p_unit) {
        redirect(`/lab/${orderId}?err=unit_mismatch`);
      }
    }
    changes.push(row);
  }
  for (const row of changes) {
    const { error } = await supabase.rpc("api_upsert_result_observation", row);
    if (error) {
      redirect(`/lab/${orderId}?err=${encodeURIComponent(publicErrorCode(error.message))}`);
    }
  }

  revalidatePath(`/lab/${orderId}`);
  redirect(`/lab/${orderId}?ok=${changes.length}`);
}

/** Signs and releases the report. Human authorisation stays explicit. */
export async function releaseReport(formData: FormData) {
  const orderId = String(formData.get("orderId") ?? "");
  const reportId = String(formData.get("reportId") ?? "");
  const supabase = await createServerSupabase();

  const detail = await supabase.rpc("api_get_lab_order_detail", { p_order_id: orderId });
  if (detail.error || !detail.data) {
    redirect(`/lab/${orderId}?view=review&err=${encodeURIComponent(detail.error?.message ? publicErrorCode(detail.error?.message) : "order_not_found")}`);
  }
  const order = detail.data as LabOrder;
  const report = await resolveOrderReport(supabase, order, orderId);
  if (report.error || !report.id || report.id !== reportId) {
    redirect(`/lab/${orderId}?view=review&err=${encodeURIComponent(report.error ? publicErrorCode(report.error) : "report_changed")}`);
  }
  if (report.final) redirect(`/lab/${orderId}?notice=already_final`);
  if (order.status !== "active") redirect(`/lab/${orderId}?err=report_changed`);

  const { data, error } = await supabase.rpc("publish_report", {
    p_diagnostic_report_id: reportId,
    p_stepup_password: String(formData.get("stepupPassword") ?? ""),
  });
  if (error) {
    redirect(`/lab/${orderId}?view=review&err=${encodeURIComponent(publicErrorCode(error.message))}`);
  }

  revalidatePath(`/lab/${orderId}`);
  if (data?.published === false && data?.reason === "already_final") {
    revalidatePath("/lab");
    redirect(`/lab/${orderId}?notice=already_final`);
  }
  if (data?.published !== true || data.report_id !== reportId || data.service_request_id !== orderId) {
    redirect(`/lab/${orderId}?view=review&err=release_unconfirmed`);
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
    redirect(`/lab/${orderId}?err=${encodeURIComponent(publicErrorCode(error.message))}`);
  }

  revalidatePath("/lab");
  revalidatePath(`/lab/${orderId}`);
  redirect("/lab?ok=held");
}

/** Takes a held lab order off hold so results can be entered (D102). */
export async function resumeLabOrder(formData: FormData) {
  const orderId = String(formData.get("orderId") ?? "").trim();
  const supabase = await createServerSupabase();

  const { error } = await supabase.rpc("api_resume_service_request", {
    p_service_request_id: orderId,
  });
  if (error) {
    redirect(`/lab/${orderId}?err=${encodeURIComponent(publicErrorCode(error.message))}`);
  }

  revalidatePath("/lab");
  revalidatePath(`/lab/${orderId}`);
  redirect(`/lab/${orderId}?ok=resumed`);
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
    redirect(`/lab/${orderId}?err=${encodeURIComponent(publicErrorCode(error.message))}`);
  }

  revalidatePath("/lab");
  revalidatePath(`/lab/${orderId}`);
  redirect("/lab?ok=rejected");
}

/** Authorizes the exact attachment, then signs the verified private storage path. */
export async function openLabAttachment(formData: FormData) {
  const orderId = String(formData.get("orderId") ?? "");
  const attachmentId = String(formData.get("attachmentId") ?? "");
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!uuid.test(orderId) || !uuid.test(attachmentId)) {
    redirect("/lab?err=invalid_argument");
  }

  const back = `/lab/${orderId}`;
  const supabase = await createServerSupabase();
  const detail = await supabase.rpc("api_get_lab_order_detail", { p_order_id: orderId });
  if (detail.error || !detail.data) redirect(`${back}?err=report_data_unavailable`);

  const report = await resolveOrderReport(supabase, detail.data as LabOrder, orderId);
  const { content } = await readLabReportContent(supabase, report.id, orderId);
  if (!content?.attachments.some(file => file.id === attachmentId)) {
    redirect(`${back}?err=report_data_unavailable`);
  }

  const { data: path, error: pathError } = await supabase.rpc("api_lab_get_attachment_signed_url", {
    p_attachment_id: attachmentId,
  });
  if (pathError || typeof path !== "string" || !path) {
    redirect(`${back}?err=report_data_unavailable`);
  }

  const { data: file, error: storageError } = await supabase.storage.from("reports").createSignedUrl(path, 60);
  if (storageError || !file?.signedUrl || !/^https?:\/\//i.test(file.signedUrl)) {
    redirect(`${back}?err=report_data_unavailable`);
  }
  redirect(file.signedUrl);
}
