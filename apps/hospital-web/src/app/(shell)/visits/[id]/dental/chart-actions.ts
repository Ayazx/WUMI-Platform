"use server";

import { revalidatePath } from "next/cache";
import { notFound } from "next/navigation";
import { requireFacilityOrRedirect } from "@/lib/action-helpers";
import { dentalStageWorkspaceEnabled } from "@/lib/dental-stage";
import { createServerSupabase } from "@/lib/supabase/server";
import { chartError, CORRECTION_REASONS, FINDINGS, isFdiTooth, isUuid, MAX_DEPTH_MM, PERIODONTAL_SITES, SURFACES, type ChartActionState } from "./chart-contract";

function read(form: FormData, key: string) {
  const value = form.get(key);
  return typeof value === "string" ? value.trim() : "";
}

const refuse = (message: string): ChartActionState => ({ kind: "failed", message });

export async function recordDentalChartEntry(
  encounterId: string,
  kind: "finding" | "periodontal",
  _previous: ChartActionState,
  form: FormData,
): Promise<ChartActionState> {
  if (!dentalStageWorkspaceEnabled()) notFound();
  if (!isUuid(encounterId)) return refuse("Choose a valid dental visit.");
  const tooth = read(form, "tooth");
  const request = read(form, "request");
  const supersedes = read(form, "supersedes");
  const reason = read(form, "reason");
  if (!isFdiTooth(tooth) || !isUuid(request) ||
      (supersedes ? !isUuid(supersedes) || !Object.hasOwn(CORRECTION_REASONS, reason) : Boolean(reason))) {
    return refuse("Check the tooth and correction reason before saving.");
  }

  const path = `/visits/${encounterId}/dental`;
  const supabase = await createServerSupabase();
  const facility = await requireFacilityOrRedirect(supabase, path);
  const args = {
    p_organization_id: facility.id,
    p_encounter_id: encounterId,
    p_tooth: tooth,
    p_request_id: request,
    p_supersedes_id: supersedes || null,
    p_reason_code: reason || null,
  };

  let result;
  if (kind === "finding") {
    const surface = read(form, "surface");
    const finding = read(form, "finding");
    if (!Object.hasOwn(SURFACES, surface) || !Object.hasOwn(FINDINGS, finding)) {
      return refuse("Choose a valid surface and finding.");
    }
    result = await supabase.rpc("api_record_dental_chart_finding", {
      ...args, p_surface: surface, p_finding: finding,
    });
  } else {
    const values = PERIODONTAL_SITES.map(site => read(form, site));
    if (values.some(value => !/^\d{1,2}$/.test(value) || Number(value) > MAX_DEPTH_MM)) {
      return refuse(`Enter six whole-number depths from 0 to ${MAX_DEPTH_MM} mm.`);
    }
    result = await supabase.rpc("api_record_dental_periodontal_measurement", {
      ...args, p_depths: values.map(Number),
    });
  }

  if (result.error || result.data?.ok !== true || !isUuid(result.data?.entry_id)) {
    return refuse(chartError(result.error?.message ?? result.data?.reason));
  }
  revalidatePath(path);
  return {
    kind: "saved",
    message: reason === "entered_in_error" ? "Entry voided. Its history was preserved."
      : supersedes ? "Correction recorded. Its history was preserved."
      : kind === "finding" ? "Finding recorded." : "Six-site measurement recorded.",
  };
}
