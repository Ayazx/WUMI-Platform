import { createServerSupabase } from "@/lib/supabase/server";
import { selectedFacility } from "@/lib/facility-context";
import { dentalScribeSettings } from "@/lib/dental-scribe-config";
import { readScribeForm, runDentalScribe, scribeSource } from "@/lib/dental-scribe-provider.mjs";
import { isUuid } from "../../chart-contract";


function json(body: object, status: number) {
  return Response.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store, max-age=0", "X-Content-Type-Options": "nosniff" },
  });
}

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) return json({ error: "unavailable" }, 404);
  const supabase = await createServerSupabase();
  const facility = await selectedFacility(supabase);
  const settings = facility && dentalScribeSettings(facility.organization_id);
  if (!facility || !settings) return json({ error: "unavailable" }, 404);
  if (request.headers.get("origin") !== settings.origin || request.headers.get("sec-fetch-site") === "cross-site") {
    return json({ error: "unavailable" }, 403);
  }
  let source;
  try {
    source = await scribeSource(await readScribeForm(request), settings.transcriptionModel !== null);
  } catch {
    return json({ error: "input" }, 400);
  }
  const { data, error } = await supabase.rpc("api_authorize_dental_scribe", {
    p_organization_id: facility.organization_id,
    p_encounter_id: id,
    p_mode: source.mode,
    p_consent_verified: true,
  });
  if (error?.message === "rate_limited") return json({ error: "rate_limited" }, 429);
  if (error || data?.ok !== true) return json({ error: "unavailable" }, 403);
  try {
    return json(await runDentalScribe(settings, source), 200);
  } catch {
    return json({ error: "draft_failed" }, 502);
  }
}
