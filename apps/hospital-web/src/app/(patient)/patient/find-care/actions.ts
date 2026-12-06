"use server";

import { randomUUID } from "node:crypto";
import { URDU_ENABLED } from "./languages";
import { redirect } from "next/navigation";
import { resolveProvider } from "@/lib/ai-gateway/index.mjs";
import { runSymptomNavigation } from "@/lib/ai-gateway/symptom-navigation.mjs";
import { publicErrorCode } from "@/lib/errors";
import { createServerSupabase } from "@/lib/supabase/server";

const UUID_RE = /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i;
const LANGS = new Set(URDU_ENABLED ? ["en", "ur"] : ["en"]);
const QUESTION_IDS = ["age_band", "sex", "pregnant", "duration", "severity", "fever"] as const;

function base(lang: string) {
  return lang === "ur" ? "/patient/find-care?lang=ur" : "/patient/find-care?lang=en";
}

function field(formData: FormData, name: string) {
  return String(formData.get(name) ?? "").trim();
}

/** Step 1: the red-flag checklist. Any tick ends the flow on the emergency screen. */
export async function startNavigation(formData: FormData) {
  const lang = LANGS.has(field(formData, "lang")) ? field(formData, "lang") : "en";
  const requestId = UUID_RE.test(field(formData, "requestId")) ? field(formData, "requestId") : randomUUID();
  const none = formData.get("noneOfThese") === "1";
  const redFlags = formData.getAll("redFlags").map((v) => String(v).trim()).filter(Boolean);
  if (!none && redFlags.length === 0) redirect(`${base(lang)}&err=choose_one`);

  const supabase = await createServerSupabase();
  const { data, error } = await supabase.rpc("api_start_symptom_navigation", {
    p_locale: lang,
    p_red_flags: none ? [] : redFlags,
    p_request_id: requestId,
  });
  // If the gate cannot be recorded, fail towards safety: anyone who ticked a sign still sees the
  // emergency screen, because it is rendered from the catalogue, not from the session.
  if (error || !data) {
    if (redFlags.length > 0) redirect(`${base(lang)}&view=emergency`);
    redirect(`${base(lang)}&err=${publicErrorCode(error?.message)}`);
  }
  const res = data as { session_id: string; gate: "emergency" | "clear" };
  if (res.gate === "emergency") redirect(`${base(lang)}&view=emergency`);
  redirect(`${base(lang)}&s=${res.session_id}`);
}

/** Step 2: category, closed questions and (only when AI is on) the patient's own words. */
export async function submitDetails(formData: FormData) {
  const lang = LANGS.has(field(formData, "lang")) ? field(formData, "lang") : "en";
  const sessionId = field(formData, "sessionId");
  if (!UUID_RE.test(sessionId)) redirect(`${base(lang)}&err=session_not_found`);
  const back = `${base(lang)}&s=${sessionId}`;

  const answers: Record<string, string | number> = {};
  for (const id of QUESTION_IDS) {
    const v = field(formData, id);
    if (!v) continue;
    answers[id] = id === "severity" ? Number(v) : v;
  }
  const category = field(formData, "category");
  const complaint = field(formData, "complaint");
  const payload: Record<string, unknown> = { answers, use_my_record: formData.get("useMyRecord") === "1" };
  if (category) payload.category_key = category;
  if (complaint) payload.complaint_text = complaint;
  if (!category && !complaint) redirect(`${back}&err=choose_area`);

  const supabase = await createServerSupabase();
  const submitted = await supabase.rpc("api_submit_symptom_answers", {
    p_session_id: sessionId,
    p_payload: payload,
    p_request_id: randomUUID(),
  });
  if (submitted.error) redirect(`${back}&err=${publicErrorCode(submitted.error.message)}`);
  const step = submitted.data as { done: boolean; next_questions: string[] };
  if (!step.done) redirect(`${back}&err=answer_all`);

  // The model only runs on the AI path; any refusal or failure leaves the deterministic map in charge.
  if (complaint) {
    await runSymptomNavigation({ supabase, sessionId, complaintText: complaint, provider: resolveProvider() });
  }

  const finalizeId = randomUUID();
  const finalized = await supabase.rpc("api_finalize_symptom_navigation", {
    p_session_id: sessionId,
    p_request_id: finalizeId,
  });
  if (finalized.error) redirect(`${back}&err=${publicErrorCode(finalized.error.message)}`);
  // The result is re-read by replaying the same finalize request: nothing clinical goes in the URL.
  redirect(`${back}&r=${finalizeId}`);
}

/** Optional: share the structured summary with an appointment the patient already booked. */
export async function shareSummary(formData: FormData) {
  const lang = LANGS.has(field(formData, "lang")) ? field(formData, "lang") : "en";
  const sessionId = field(formData, "sessionId");
  const resultId = field(formData, "resultId");
  const appointmentId = field(formData, "appointmentId");
  const back = `${base(lang)}&s=${sessionId}&r=${resultId}`;
  if (![sessionId, resultId, appointmentId].every((v) => UUID_RE.test(v))) redirect(`${back}&err=invalid_argument`);

  const supabase = await createServerSupabase();
  const { error } = await supabase.rpc("api_share_navigation_summary", {
    p_session_id: sessionId,
    p_appointment_id: appointmentId,
    p_request_id: randomUUID(),
  });
  redirect(error ? `${back}&err=${publicErrorCode(error.message)}` : `${back}&shared=1`);
}
