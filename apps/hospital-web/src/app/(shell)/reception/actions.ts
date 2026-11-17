"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireActiveFacility } from "@/lib/facility-context";
import { createServerSupabase } from "@/lib/supabase/server";

/**
 * Starts an identity verification and says which provider will answer.
 *
 * `p_request_id` is minted per click: the RPC is idempotent on it, so a retried submit returns the
 * same event instead of charging twice. The service code comes from the screen, which only offers
 * services the RPC itself reports as usable.
 */
export async function verifyIdentity(formData: FormData) {
  const supabase = await createServerSupabase();
  let organizationId: string;
  try {
    organizationId = (await requireActiveFacility(supabase)).organization_id;
  } catch (error) {
    const target = String(formData.get("back") ?? "/reception");
    redirect(`${target}${target.includes("?") ? "&" : "?"}err=${encodeURIComponent(error instanceof Error ? error.message : "not_authorized")}`);
  }
  const patientId = String(formData.get("patientId") ?? "");
  const serviceCode = String(formData.get("serviceCode") ?? "");
  const back = String(formData.get("back") ?? "/reception");

  const { data, error } = await supabase.rpc("api_start_identity_verification", {
    p_organization_id: organizationId,
    p_patient_id: patientId,
    p_service_code: serviceCode,
    p_request_id: crypto.randomUUID(),
  });

  if (error) {
    redirect(`${back}${back.includes("?") ? "&" : "?"}err=${encodeURIComponent(error.message)}`);
  }

  const status = (data as { status?: string } | null)?.status ?? "pending";
  revalidatePath("/reception");
  redirect(`${back}${back.includes("?") ? "&" : "?"}ok=${encodeURIComponent(status)}`);
}
