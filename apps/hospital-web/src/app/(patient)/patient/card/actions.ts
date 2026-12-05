"use server";

import { publicErrorCode } from "@/lib/errors";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createServerSupabase } from "@/lib/supabase/server";

export async function regenerateCardToken() {
  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { error } = await supabase.rpc("api_regenerate_card_token");
  if (error) {
    redirect(`/patient/card?err=${encodeURIComponent(publicErrorCode(error.message))}`);
  }

  revalidatePath("/patient/card");
  redirect("/patient/card?ok=rotated");
}
