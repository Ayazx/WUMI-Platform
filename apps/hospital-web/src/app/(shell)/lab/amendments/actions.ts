"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireFacilityOrRedirect } from "@/lib/action-helpers";
import { createServerSupabase } from "@/lib/supabase/server";
import { labErrorCode } from "@/components/lab/copy";

const path = "/lab/amendments";
type Operation = "accession" | "reject" | "amend" | "attest" | "charge" | "charge_status";

export async function changeLabRecord(expectedFacility: string, operation: Operation, form: FormData) {
  const supabase = await createServerSupabase();
  const facility = await requireFacilityOrRedirect(supabase, path);
  if (facility.id !== expectedFacility) redirect(`${path}?err=facility_changed`);

  const field = (key: string) => String(form.get(key) ?? "").trim();
  const password = String(form.get("password") ?? "");
  const report = field("report");
  // Amend and attest return to the report they were made on.
  const back = (query: string) => `${path}?${query}${report ? `&report=${encodeURIComponent(report)}` : ""}`;
  let result;
  switch (operation) {
    case "accession": {
      // shortcut: datetime-local carries no zone; read it as Pakistan wall time (+05:00, no DST), like MAR. Use the lab's zone once labs open elsewhere.
      const collected = new Date(`${field("collected")}:00+05:00`);
      if (Number.isNaN(collected.getTime())) redirect(`${path}?err=invalid_argument`);
      result = await supabase.rpc("api_accession_lab_specimen", {
        p_facility_id: facility.id, p_service_request_id: field("order"), p_accession_barcode: field("barcode"),
        p_specimen_type: field("specimen"), p_collected_at: collected.toISOString(), p_request_id: field("request"),
        p_replaces_specimen_id: field("replaces") || null,
      });
      break;
    }
    case "reject":
      result = await supabase.rpc("api_reject_lab_specimen", {
        p_facility_id: facility.id, p_specimen_id: field("specimen"), p_reason_code: field("reason"),
        p_recollect: form.get("recollect") === "on", p_note: field("note") || null,
      });
      break;
    case "amend": {
      // Only results the signer filled in are sent; blank fields keep their released value.
      const changes: Record<string, string | number>[] = [];
      for (const [key, raw] of form.entries()) {
        const value = String(raw).trim();
        if (!value) continue;
        if (key.startsWith("q:")) {
          const quantity = Number(value);
          if (!Number.isFinite(quantity)) redirect(back("err=invalid_argument"));
          changes.push({ observation_id: key.slice(2), value_quantity: quantity });
        } else if (key.startsWith("s:")) {
          changes.push({ observation_id: key.slice(2), value_string: value });
        }
      }
      if (changes.length === 0) redirect(back("err=amendment_changes_nothing"));
      result = await supabase.rpc("api_amend_lab_report", {
        p_facility_id: facility.id, p_diagnostic_report_id: report, p_new_status: field("kind"),
        p_reason: field("reason"), p_changes: changes, p_request_id: field("request"), p_stepup_password: password,
      });
      break;
    }
    case "attest":
      result = await supabase.rpc("api_attest_legacy_lab_report", {
        p_facility_id: facility.id, p_diagnostic_report_id: report, p_attestation: field("attestation"),
        p_request_id: field("request"), p_stepup_password: password,
      });
      break;
    case "charge":
      result = await supabase.rpc("api_post_lab_accession_charge", {
        p_facility_id: facility.id, p_specimen_id: field("specimen"), p_amount: field("amount"),
        p_currency: field("currency"), p_request_id: field("request"),
      });
      break;
    case "charge_status":
      result = await supabase.rpc("api_change_lab_accession_charge_status", {
        p_facility_id: facility.id, p_charge_id: field("charge"), p_status: field("status"), p_reason: field("reason"),
      });
      break;
    default:
      redirect(`${path}?err=invalid_argument`);
  }
  if (result.error || result.data?.ok !== true) redirect(back(`err=${labErrorCode(result.error?.message)}`));
  revalidatePath(path);
  const critical = operation === "amend" && result.data.critical === true ? "&critical=1" : "";
  redirect(back(`saved=${operation}${critical}`));
}
