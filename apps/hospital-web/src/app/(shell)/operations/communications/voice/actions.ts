"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { selectedFacility } from "@/lib/facility-context";
import { createServerSupabase } from "@/lib/supabase/server";
import { voiceId } from "@/lib/voice-agent-runtime";

const path = "/operations/communications/voice";

export async function refreshVoiceMonitor() {
  revalidatePath(path);
  redirect(path);
}

export async function routeVoiceCallback(form: FormData) {
  const supabase = await createServerSupabase();
  const facility = await selectedFacility(supabase);
  const session = form.get("session");
  const action = form.get("action");
  if (!facility || typeof session !== "string" || !voiceId.test(session)) redirect(`${path}?result=unavailable`);

  const result = action === "queue" ? await supabase.rpc("api_escalate_voice_call_to_handoff", {
    p_facility_id: facility.id, p_session_id: session, p_request_id: crypto.randomUUID(),
  }) : null;
  if (!result || result.error || result.data?.ok !== true) redirect(`${path}?result=unavailable`);
  revalidatePath(path);
  redirect(`${path}?result=queued`);
}
