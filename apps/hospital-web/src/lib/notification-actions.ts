"use server";

import { revalidatePath } from "next/cache";
import { createServerSupabase } from "@/lib/supabase/server";
import { getReportAlerts, reportAlertStatus, type ReportAlertStatus } from "./report-alerts";

type ActionResult = { ok: boolean; error?: string };

type RecipientNotification = { id: string; kind?: string; resource_id?: string; read_at?: string | null };

function criticalNotification(item: RecipientNotification) {
  return item.kind === "result_critical" || item.kind === "result_critical_escalation";
}

async function findRecipientNotification(matches: (item: RecipientNotification) => boolean) {
  const supabase = await createServerSupabase();
  const limit = 20;
  const seen = new Set<string>();
  for (let offset = 0; ; offset += limit) {
    const { data, error } = await supabase.rpc("api_list_my_notifications", { p_limit: limit, p_offset: offset });
    if (error || !Array.isArray(data)) return null;
    const rows = data.filter((row): row is RecipientNotification => typeof row?.id === "string");
    const match = rows.find(matches);
    if (match) return match;
    const lastId = rows.at(-1)?.id;
    if (data.length < limit || !lastId || seen.has(lastId)) return null;
    seen.add(lastId);
  }
}

function ownsAlertNotification(reportId: string) {
  return findRecipientNotification((item) => criticalNotification(item) && item.resource_id === reportId);
}

export async function readReportAlertStatus(reportId: string): Promise<ReportAlertStatus> {
  const status = await reportAlertStatus(reportId);
  if (status !== "pending") return status;
  const recipient = await ownsAlertNotification(reportId).catch(() => null);
  return recipient ? "pending" : "unavailable";
}

export async function acknowledgeReportAlerts(reportId: string): Promise<ActionResult> {
  if (!reportId || !(await ownsAlertNotification(reportId))) {
    return { ok: false, error: "notification_unavailable" };
  }
  return acknowledgeScopedReport(reportId);
}

async function acknowledgeScopedReport(reportId: string): Promise<ActionResult> {
  const pending = await getReportAlerts();
  if (!pending) return { ok: false, error: "alert_status_unavailable" };
  const matches = pending.rows.filter((row) => row.diagnostic_report_id === reportId);
  if (!matches.length) {
    const status = await reportAlertStatus(reportId);
    return status === "acknowledged" ? { ok: true } : { ok: false, error: "alert_status_unavailable" };
  }
  const supabase = await createServerSupabase();
  let requiresConfirmation = false;
  for (const alert of matches) {
    const { data, error } = await supabase.rpc("api_acknowledge_critical_result", {
      p_alert_id: alert.alert_id,
      p_organization_id: pending.facilityId,
      p_action_taken: "Critical lab result reviewed and acknowledged in workstation.",
    });
    if (error || data?.ok === false || data === false) return { ok: false, error: error?.message ?? "acknowledgement_failed" };
    // The database permits only one open alert per report. Replays identify the
    // same alert and return its saved timestamp, omitting the report ID.
    const confirmed = data?.acknowledged === true && data.alert_id === alert.alert_id &&
      typeof data.acknowledged_at === "string" && data.acknowledged_at.length > 0 &&
      (data.diagnostic_report_id === reportId ||
        (data.already_acknowledged === true && data.diagnostic_report_id == null));
    if (!confirmed) requiresConfirmation = true;
  }
  if (requiresConfirmation && await reportAlertStatus(reportId, true) !== "acknowledged") {
    return { ok: false, error: "acknowledgement_unconfirmed" };
  }
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function acknowledgeNotificationAction(payload: {
  id: string;
  kind?: string | null;
  resourceId?: string | null;
}): Promise<ActionResult> {
  const id = typeof payload?.id === "string" ? payload.id.trim() : "";
  if (!id) return { ok: false, error: "invalid_argument" };
  const supabase = await createServerSupabase();
  // Resolve the recipient's own notification. Action arguments cannot establish its kind or report identity.
  const notification = await findRecipientNotification((item) => item.id === id);
  if (!notification) return { ok: false, error: "notification_unavailable" };
  if (criticalNotification(notification)) {
    if (typeof notification.resource_id !== "string") return { ok: false, error: "alert_status_unavailable" };
    const ack = await acknowledgeScopedReport(notification.resource_id);
    if (!ack.ok) return ack;
  }
  if (!notification.read_at) {
    const read = await supabase.rpc("api_mark_notification_read", { p_id: id });
    if (read.error) return { ok: false, error: read.error.message };
    // The RPC returns marked:false for an already-read row and for a missing recipient row.
    if (read.data?.marked !== true || read.data?.id !== id) {
      const current = await findRecipientNotification((item) => item.id === id);
      if (typeof current?.read_at !== "string" || !current.read_at) {
        return { ok: false, error: "mark_read_unconfirmed" };
      }
    }
  }
  revalidatePath("/", "layout");
  return { ok: true };
}
