"use server";

import { notFound, redirect } from "next/navigation";
import { requireFacilityOrRedirect } from "@/lib/action-helpers";
import { dentalStageWorkspaceEnabled } from "@/lib/dental-stage";
import { createServerSupabase } from "@/lib/supabase/server";

export async function billDentalStage(form: FormData) {
  if (!dentalStageWorkspaceEnabled()) notFound();
  const supabase = await createServerSupabase();
  const facility = await requireFacilityOrRedirect(supabase, "/billing/dental");
  const { data, error } = await supabase.rpc("api_bill_dental_stage", {
    p_organization_id: facility.id,
    p_stage_id: String(form.get("stage") ?? ""),
  });
  if (error || !data?.ok || !data.invoice_id) redirect("/billing/dental?failed=1");
  redirect(`/billing/${encodeURIComponent(data.invoice_id)}`);
}
