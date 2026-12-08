import { cache } from "react";
import { readFacilities, selectedFacility } from "@/lib/facility-context";
import { createServerSupabase } from "@/lib/supabase/server";

export type ReportAlertStatus = "pending" | "acknowledged" | "unavailable";
const LIMIT = 50;

type AlertRow = { alert_id: string; diagnostic_report_id: string; status?: string; acknowledged_at?: string | null };

async function readAlerts(facilityId: string, status: "pending" | "all") {
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.rpc("api_list_critical_results", {
    p_organization_id: facilityId, p_status: status, p_limit: LIMIT,
  });
  const items = data?.items;
  if (error || !Array.isArray(items)) return null;
  const rows = items.filter((item): item is AlertRow =>
    typeof item?.alert_id === "string" && item.alert_id.length > 0 &&
    typeof item?.diagnostic_report_id === "string" && item.diagnostic_report_id.length > 0,
  );
  // With only a bounded list contract, an unseen row cannot prove that a report was acknowledged.
  const reportedTotal = data.total == null ? null : Number(data.total);
  const complete = reportedTotal === null ? items.length < LIMIT : reportedTotal === items.length;
  return { rows, complete: rows.length === items.length && complete };
}

export async function getReportAlerts() {
  const supabase = await createServerSupabase();
  const facility = await selectedFacility(supabase);
  if (!facility) return null;
  const pending = await readAlerts(facility.id, "pending");
  if (!pending) return null;
  return { facilityId: facility.id, ...pending };
}

const cachedPending = cache(getReportAlerts);
const cachedAll = cache((facilityId: string) => readAlerts(facilityId, "all"));

export async function reportAlertStatus(reportId: string, fresh = false): Promise<ReportAlertStatus> {
  const pending = await (fresh ? getReportAlerts() : cachedPending()).catch(() => null);
  if (!pending) return "unavailable";
  if (pending.rows.some((row) => row.diagnostic_report_id === reportId)) return "pending";
  if (!pending.complete) return "unavailable";
  const all = await (fresh ? readAlerts(pending.facilityId, "all") : cachedAll(pending.facilityId)).catch(() => null);
  if (!all) return "unavailable";
  let matches = all.rows.filter((row) => row.diagnostic_report_id === reportId);
  // FB-D31: the alert lives at the facility that ordered the test. A clinician who acknowledged it there
  // and now works at another facility must still see it as acknowledged, not as unknown.
  if (!matches.length) {
    const others = (await readFacilities().catch(() => [])).filter((f) => f.organization_id !== pending.facilityId);
    for (const facility of others) {
      const rows = (await cachedAll(facility.organization_id).catch(() => null))?.rows.filter((row) => row.diagnostic_report_id === reportId);
      if (rows?.length) { matches = rows; break; }
    }
  }
  return matches.length && matches.every((row) => row.status === "acknowledged" || Boolean(row.acknowledged_at))
    ? "acknowledged" : "unavailable";
}
