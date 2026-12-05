"use server";

import { publicErrorCode } from "@/lib/errors";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createServerSupabase } from "@/lib/supabase/server";

/**
 * Append-only: an addendum adds text beside the signed note and never rewrites it.
 * The page re-reads the visit, so the new text appears in the list.
 */
export async function addAddendum(formData: FormData) {
  const supabase = await createServerSupabase();
  const id = String(formData.get("encounterId") ?? "");
  const { error } = await supabase.rpc("api_add_encounter_addendum", {
    p_encounter_id: id,
    p_text: String(formData.get("text") ?? ""),
  });

  if (error) redirect(`/visits/${id}?err=${encodeURIComponent(publicErrorCode(error.message))}`);

  revalidatePath(`/visits/${id}`);
  redirect(`/visits/${id}?ok=1`);
}
