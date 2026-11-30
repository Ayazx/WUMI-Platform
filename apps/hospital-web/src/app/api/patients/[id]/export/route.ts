import { NextResponse } from "next/server";
import { refusal, refusalHttpStatus } from "@/lib/errors";
import { selectedFacility } from "@/lib/facility-context";
import { createServerSupabase } from "@/lib/supabase/server";

export const instant = false;

/**
 * GET /api/patients/[id]/export — the patient's record as one downloadable file.
 *
 * Authenticates the caller, verifies an active facility, and delegates to
 * `api_export_patient_record`, which refuses with `not_authorized` when the
 * caller has no treatment relationship.
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const supabase = await createServerSupabase();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json(
      { data: null, error: { code: "not_authenticated", message: refusal("not_authenticated") } },
      { status: 401 },
    );
  }

  const facility = await selectedFacility(supabase);
  if (!facility) {
    return NextResponse.json(
      { data: null, error: { code: "not_authorized", message: refusal("not_authorized") } },
      { status: 403 },
    );
  }

  const { data, error } = await supabase.rpc("api_export_patient_record", {
    p_patient_id: id,
  });

  if (error) {
    return NextResponse.json(
      { data: null, error: { code: error.message, message: refusal(error.message) } },
      { status: refusalHttpStatus(error.message) },
    );
  }

  const bundle = (data ?? {}) as { patient?: { app_id?: string } };
  const appId = (bundle.patient?.app_id ?? id).replace(/[^A-Za-z0-9._-]/g, "-");
  const name = `wumi-record-${appId}-${new Date().toISOString().slice(0, 10)}.json`;

  return new Response(JSON.stringify(bundle, null, 2), {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "content-disposition": `attachment; filename="${name}"`,
      "cache-control": "no-store",
    },
  });
}
