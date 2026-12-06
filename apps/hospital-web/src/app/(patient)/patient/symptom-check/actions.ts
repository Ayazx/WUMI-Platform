"use server";

import { redirect } from "next/navigation";
import { createServerSupabase } from "@/lib/supabase/server";

const UUID_RE = /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i;

export async function evaluateSymptomCheck(formData: FormData) {
  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const facilityIdRaw = String(formData.get("facilityId") ?? "").trim();
  const facilityId = UUID_RE.test(facilityIdRaw) ? facilityIdRaw : null;
  const symptomCategory = String(formData.get("symptomCategory") ?? "general").trim() || "general";
  const redFlags = formData
    .getAll("redFlags")
    .map((v) => String(v).trim())
    .filter(Boolean);

  const { data, error } = await supabase.rpc("api_evaluate_symptom_routing", {
    p_facility_id: facilityId,
    p_symptom_category: symptomCategory,
    p_red_flag_codes: redFlags,
  });

  if (error || !data || typeof data !== "object") {
    redirect("/patient/symptom-check?status=protocol_not_approved&red_flag=" + (redFlags.length > 0 ? "1" : "0"));
  }

  const res = data as {
    status?: string;
    recommended_specialty?: string | null;
    red_flag_detected?: boolean;
    staffed_route_available?: boolean;
  };

  const params = new URLSearchParams({
    status: String(res.status ?? "protocol_not_approved"),
    category: symptomCategory,
    red_flag: res.red_flag_detected ? "1" : "0",
    staffed: res.staffed_route_available ? "1" : "0",
  });
  if (res.recommended_specialty) {
    params.set("specialty", res.recommended_specialty);
  }

  redirect(`/patient/symptom-check?${params.toString()}`);
}
