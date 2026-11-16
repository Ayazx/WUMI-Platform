import { NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";

export const instant = false;

/**
 * GET /api/patients/[id]/export — the patient's record as one downloadable file.
 *
 * The bundle is built inside the database (`api_export_patient_record`), which refuses with
 * `not_authorized` when the caller has no treatment relationship. That refusal is the whole
 * permission model: nothing is assembled here, so there is no second copy of the rules to drift.
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const supabase = await createServerSupabase();

  const { data, error } = await supabase.rpc("api_export_patient_record", {
    p_patient_id: id,
  });

  if (error) {
    const status =
      error.message === "not_authorized"
        ? 403
        : error.message === "not_authenticated"
          ? 401
          : error.message === "patient_not_found"
            ? 404
            : 400;
    return NextResponse.json({ error: error.message }, { status });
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
