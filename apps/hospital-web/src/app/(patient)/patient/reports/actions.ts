"use server";

import { publicErrorCode } from "@/lib/errors";
import { redirect } from "next/navigation";
import { createServerSupabase } from "@/lib/supabase/server";

export async function openReportAttachment(formData: FormData) {
  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const attachmentId = String(formData.get("attachmentId") ?? "").trim();
  if (!attachmentId) {
    redirect("/patient/reports?err=invalid_argument");
  }

  const { data, error } = await supabase.rpc("api_get_report_signed_url", {
    p_attachment_id: attachmentId,
  });

  if (error || typeof data !== "string" || !data) {
    redirect(
      `/patient/reports?err=${encodeURIComponent(error?.message ? publicErrorCode(error?.message) : "not_found")}`,
    );
  }

  // Only allow safe http(s) signed URLs returned by the server
  if (!/^https?:\/\//i.test(data)) {
    redirect("/patient/reports?err=invalid_argument");
  }

  redirect(data);
}
