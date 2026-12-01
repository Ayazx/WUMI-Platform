"use server";

import { revalidatePath } from "next/cache";
import { selectedFacility } from "@/lib/facility-context";
import { createServerSupabase } from "@/lib/supabase/server";

type CriticalAlertRow = {
  alert_id?: unknown;
  diagnostic_report_id?: unknown;
};

export async function acknowledgeNotificationAction(payload: {
  id: string;
  kind?: string | null;
  resourceId?: string | null;
}): Promise<{ ok: boolean; error?: string }> {
  const id = payload.id?.trim();
  if (!id) {
    return { ok: false, error: "invalid_argument" };
  }

  const supabase = await createServerSupabase();
  const { error } = await supabase.rpc("api_mark_notification_read", {
    p_id: id,
  });
  if (error) {
    return { ok: false, error: error.message };
  }

  const isCritical =
    payload.kind === "result_critical" ||
    payload.kind === "result_critical_escalation";

  if (isCritical && payload.resourceId) {
    try {
      const facility = await selectedFacility(supabase);
      if (facility?.id) {
        const { data: listData } = await supabase.rpc(
          "api_list_critical_results",
          {
            p_organization_id: facility.id,
            p_status: "pending",
            p_limit: 50,
          },
        );
        const items = Array.isArray((listData as { items?: unknown } | null)?.items)
          ? ((listData as { items: unknown[] }).items as CriticalAlertRow[])
          : [];
        const matchingAlerts = items.filter(
          (row) =>
            row &&
            typeof row === "object" &&
            row.diagnostic_report_id === payload.resourceId &&
            typeof row.alert_id === "string" &&
            row.alert_id.length > 0,
        );
        for (const alert of matchingAlerts) {
          await supabase.rpc("api_acknowledge_critical_result", {
            p_alert_id: String(alert.alert_id),
            p_organization_id: facility.id,
            p_action_taken:
              "Critical lab result reviewed and acknowledged in workstation.",
          });
        }
      }
    } catch {
      // Marking the notification read already succeeded; never block UI confirmation.
    }
  }

  revalidatePath("/", "layout");
  return { ok: true };
}
