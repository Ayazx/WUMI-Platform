import type { SupabaseClient } from "@supabase/supabase-js";

export type LabOrder = {
  id: string;
  patient_app_id: string;
  code_system: string;
  code_code: string;
  code_display: string;
  priority: string;
  status: string;
  authored_on?: string | null;
  reason: string | null;
  patient_age: number | null;
  patient_sex: string | null;
  diagnostic_report_id?: string | null;
};

export type LabObservation = {
  id?: string | null;
  code_system?: string | null;
  code: string | null;
  code_display: string | null;
  value_type?: string | null;
  value_quantity: number | null;
  value_string?: string | null;
  value_integer?: number | null;
  value_boolean?: boolean | null;
  value_codeable_system?: string | null;
  value_codeable_code?: string | null;
  value_codeable_display?: string | null;
  range_low?: number | null;
  range_high?: number | null;
  range_unit?: string | null;
  unit: string | null;
  interpretation: string | null;
  interpretation_overridden?: boolean;
  note?: string | null;
  status?: string | null;
};

type Report = { id: string; final: boolean; error: string | null };
const finalStatuses = new Set(["final", "amended", "corrected", "appended"]);
const unavailable = {
  id: "",
  final: false,
  error: "report_lookup_unavailable",
};

export async function resolveOrderReport(
  supabase: SupabaseClient,
  order: LabOrder,
  orderId: string,
): Promise<Report> {
  if (
    order.id !== orderId ||
    typeof order.patient_app_id !== "string" ||
    !order.patient_app_id
  )
    return unavailable;
  if ("diagnostic_report_id" in order) {
    const id = order.diagnostic_report_id;
    if (id === null && order.status !== "completed")
      return { id: "", final: false, error: null };
    return typeof id === "string" && id.trim()
      ? { id, final: order.status === "completed", error: null }
      : unavailable;
  }
  // Older order projections omit the report reference. Resolve it under the lab's read authority.
  const limit = 50;
  const visitedPages = new Set<string>();
  for (let offset = 0; ; offset += limit) {
    const { data, error } = await supabase.rpc("api_get_lab_results", {
      p_status_filter: null,
      p_search: order.patient_app_id,
      p_limit: limit,
      p_offset: offset,
    });
    if (error) return { ...unavailable, error: error.message };
    if (
      !Array.isArray(data) ||
      data.length > limit ||
      data.some(
        (row) =>
          !row ||
          typeof row.id !== "string" ||
          !row.id ||
          typeof row.service_request_id !== "string" ||
          typeof row.patient_app_id !== "string" ||
          typeof row.status !== "string",
      )
    )
      return unavailable;
    const match = data.find(
      (row) =>
        row.service_request_id === orderId &&
        row.patient_app_id === order.patient_app_id,
    );
    if (match)
      return {
        id: match.id,
        final: finalStatuses.has(match.status),
        error: null,
      };
    if (data.length < limit)
      return order.status === "completed"
        ? unavailable
        : { id: "", final: false, error: null };
    const pageKey = JSON.stringify(data.map((row) => row.id));
    if (visitedPages.has(pageKey)) return unavailable;
    visitedPages.add(pageKey);
  }
}

export function isLabObservationList(data: unknown): data is LabObservation[] {
  return (
    Array.isArray(data) &&
    data.every((row) => {
      if (
        !row ||
        typeof row !== "object" ||
        !(
          typeof row.code === "string" ||
          (row.code == null && typeof row.code_display === "string")
        ) ||
        (row.interpretation != null && typeof row.interpretation !== "string")
      )
        return false;
      return (
        Number.isFinite(row.value_quantity) ||
        Number.isInteger(row.value_integer) ||
        typeof row.value_boolean === "boolean" ||
        typeof row.value_string === "string" ||
        typeof row.value_codeable_code === "string" ||
        typeof row.value_codeable_display === "string"
      );
    })
  );
}

export function savedResultValue(result: LabObservation): string {
  const value =
    result.value_codeable_display ??
    result.value_codeable_code ??
    result.value_quantity ??
    result.value_string ??
    result.value_integer ??
    result.value_boolean;
  return value === true
    ? "True"
    : value === false
      ? "False"
      : value == null
        ? "Value unavailable"
        : String(value);
}

export function savedRange(result: LabObservation): string {
  if (result.range_low == null && result.range_high == null)
    return "No saved reference range";
  const limits =
    result.range_low == null
      ? `≤ ${result.range_high}`
      : result.range_high == null
        ? `≥ ${result.range_low}`
        : `${result.range_low}–${result.range_high}`;
  return [limits, result.range_unit].filter(Boolean).join(" ");
}

export function canEditSavedResult(
  result: LabObservation,
  kind: "quantity" | "coded",
): boolean {
  if (
    result.interpretation_overridden ||
    result.status === "entered-in-error" ||
    finalStatuses.has(result.status ?? "") ||
    result.value_string != null ||
    result.value_integer != null ||
    result.value_boolean != null
  )
    return false;
  const storedKind =
    result.value_type === "codeable" ? "coded" : result.value_type;
  if (storedKind && storedKind !== kind) return false;
  return kind === "coded"
    ? Boolean(result.value_codeable_code)
    : result.value_quantity != null && !result.value_codeable_code;
}

type LabReportAttachment = { id: string; title: string | null; mime: string | null };
export type LabReportContent = {
  status: string;
  issued_at: string | null;
  collected_at: string | null;
  specimen_type: string | null;
  conclusion: string | null;
  attachments: LabReportAttachment[];
  observations: LabObservation[];
};

export function isReleasedLabReport(status: string): boolean {
  return finalStatuses.has(status);
}

export async function readLabReportContent(
  supabase: SupabaseClient,
  reportId: string,
  orderId: string,
): Promise<{ content: LabReportContent | null; error: string | null }> {
  if (!reportId) return { content: null, error: null };
  const { data, error } = await supabase.rpc("api_get_lab_report_content", {
    p_diagnostic_report_id: reportId,
  });
  if (error) return { content: null, error: error.message };

  const nullableText = (value: unknown) => value === null || typeof value === "string";
  if (
    data?.id !== reportId ||
    data.service_request_id !== orderId ||
    typeof data.status !== "string" ||
    ![data.issued_at, data.collected_at, data.specimen_type, data.conclusion].every(nullableText) ||
    !isLabObservationList(data.observations) ||
    !Array.isArray(data.attachments) ||
    data.attachments.some((file: LabReportAttachment | null) =>
      !file || typeof file.id !== "string" || !file.id || !nullableText(file.title) || !nullableText(file.mime)
    )
  ) {
    return { content: null, error: "report_data_unavailable" };
  }

  return { content: data as LabReportContent, error: null };
}
