"use server";

import { publicErrorCode } from "@/lib/errors";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireActiveFacility } from "@/lib/facility-context";
import { createServerSupabase } from "@/lib/supabase/server";

/** Claims an order for this lab (audited, and the only path that sets accepted_at). */
export async function acceptOrder(formData: FormData) {
  const supabase = await createServerSupabase();
  const facility = await requireActiveFacility(supabase);

  const { data, error } = await supabase.rpc("api_accept_service_request", {
    p_service_request_id: String(formData.get("orderId") ?? ""),
    p_organization_id: facility.organization_id,
  });
  if (error) redirect(`/lab?err=${encodeURIComponent(publicErrorCode(error.message))}`);
  const claim = data as { claimed?: boolean; reason?: string } | null;
  if (claim?.claimed !== true) {
    redirect(`/lab?err=${encodeURIComponent(publicErrorCode(claim?.reason ?? "already_accepted"))}`);
  }

  revalidatePath("/lab");
  redirect("/lab?ok=accepted");
}
