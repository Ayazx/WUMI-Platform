import { GATEWAY_ERRORS, normalizeError, resolveProvider } from "@/lib/ai-gateway/index.mjs";
import { runSymptomNavigation, TASK as SYMPTOM_TASK } from "@/lib/ai-gateway/symptom-navigation.mjs";
import { createServerSupabase } from "@/lib/supabase/server";

// The single AI gateway route (A-01..A-07). Product code never calls a provider; it calls this, or
// the same lib function from a server action. Tasks are a closed list.
const UUID_RE = /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i;
const HEADERS = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };

function refuse(code: string) {
  const err = normalizeError(code);
  return Response.json({ ok: false, error: err }, { status: GATEWAY_ERRORS[err.code]?.status ?? 400, headers: HEADERS });
}

export async function POST(request: Request, { params }: { params: Promise<{ task: string }> }) {
  const { task } = await params;
  if (task !== SYMPTOM_TASK) return refuse("unknown_task");

  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return refuse("not_authenticated");

  let body: { session_id?: unknown; complaint_text?: unknown };
  try {
    body = await request.json();
  } catch {
    return refuse("invalid_argument");
  }
  const sessionId = typeof body.session_id === "string" ? body.session_id : "";
  const complaint = typeof body.complaint_text === "string" ? body.complaint_text.trim() : "";
  if (!UUID_RE.test(sessionId) || complaint.length < 3 || complaint.length > 500) return refuse("invalid_argument");

  const run = await runSymptomNavigation({ supabase, sessionId, complaintText: complaint, provider: resolveProvider() });
  if (!run.ok) return refuse(run.error.code);
  // AIS-02: the result is data for plain-text rendering; nothing here is HTML.
  return Response.json({ ok: true, fallback: run.fallback, result: run.result }, { headers: HEADERS });
}
