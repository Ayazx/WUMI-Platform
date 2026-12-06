"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createServerSupabase } from "@/lib/supabase/server";
import { selectedFacility } from "@/lib/facility-context";
import { parseSweepRequest, summarizeRuns, type SweepRun } from "./health";

const path = "/operations/automations";
const allowedErrors = new Set(["not_authorized", "invalid_argument", "confirm_required", "rate_limited"]);

function refuse(error: string): never {
  redirect(`${path}?err=${encodeURIComponent(allowedErrors.has(error) ? error : "unavailable")}`);
}

export async function runAutomationSweep(form: FormData) {
  const supabase = await createServerSupabase();
  const facility = await selectedFacility(supabase);
  if (!facility) refuse("not_authorized");

  const request = parseSweepRequest({ job: form.get("job"), mode: form.get("mode"), confirm: form.get("confirm") });
  if (!request.ok) refuse(request.reason);

  const { data, error } = await supabase.rpc("api_run_facility_automation_sweep", {
    p_facility_id: facility.id,
    p_job: request.job,
    p_dry_run: request.dryRun,
  });
  if (error) refuse(error.message);

  const summary = summarizeRuns(((data as { runs?: SweepRun[] } | null)?.runs) ?? []);
  revalidatePath(path);
  const counts = new URLSearchParams({
    ok: request.dryRun ? "dry" : "real",
    scanned: String(summary.scanned),
    acted: String(summary.acted),
    failed: String(summary.failed),
    skipped: String(summary.skipped),
  });
  redirect(`${path}?${counts}`);
}
