"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createServerSupabase } from "@/lib/supabase/server";

/** Cancels an open lab/diagnostic service request authored on an encounter. */
export async function cancelOrder(formData: FormData) {
  const serviceRequestId = String(formData.get("serviceRequestId") ?? "").trim();
  if (!serviceRequestId) {
    redirect("/worklist?err=invalid_argument");
  }

  const supabase = await createServerSupabase();
  const { error } = await supabase.rpc("api_cancel_service_request", {
    p_service_request_id: serviceRequestId,
  });
  if (error) {
    redirect(`/worklist?err=${encodeURIComponent(error.message)}`);
  }

  revalidatePath("/worklist");
  redirect("/worklist?ok=cancelled");
}
