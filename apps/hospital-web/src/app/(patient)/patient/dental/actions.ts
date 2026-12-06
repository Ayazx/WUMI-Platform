"use server";

import { notFound, redirect } from "next/navigation";
import { createServerSupabase } from "@/lib/supabase/server";
import { dentalStageWorkspaceEnabled } from "@/lib/dental-stage";

export async function decideDentalStage(form: FormData) {
  if (!dentalStageWorkspaceEnabled()) notFound();
  const decision = String(form.get("decision") ?? "");
  if (!["approved", "declined", "withdrawn"].includes(decision)) {
    redirect("/patient/dental?result=failed");
  }
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.rpc("api_decide_dental_stage", {
    p_organization_id: String(form.get("organization") ?? ""),
    p_stage_id: String(form.get("stage") ?? ""),
    p_decision: decision,
    p_expected_decision_id: String(form.get("decisionVersion") ?? "") || null,
  });
  redirect(`/patient/dental?result=${!error && data?.ok ? decision : "failed"}`);
}

export async function acknowledgeDentalEstimate(form: FormData) {
  if (!dentalStageWorkspaceEnabled()) notFound();
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.rpc("api_acknowledge_dental_estimate", {
    p_organization_id: String(form.get("organization") ?? ""),
    p_stage_id: String(form.get("stage") ?? ""),
    p_amount: String(form.get("amount") ?? ""),
    p_currency: String(form.get("currency") ?? ""),
  });
  redirect(`/patient/dental?result=${!error && data?.ok ? "estimate-acknowledged" : "failed"}`);
}
