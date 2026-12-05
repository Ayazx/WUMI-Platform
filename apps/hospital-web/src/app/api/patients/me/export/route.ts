import { connection, NextResponse } from "next/server";
import { refusal, refusalHttpStatus, publicErrorCode } from "@/lib/errors";
import { isFhirBundle } from "@/lib/record-export";
import { apiSession } from "@/lib/auth/api-session";

/**
 * GET /api/patients/me/export — dynamic patient-initiated FHIR R4 health record export.
 *
 * Uses `connection()` so Next.js 16 never prerenders or caches PHI responses.
 * Verifies the authenticated caller, resolves their own patient ID, and delegates
 * to the audited FHIR bundle export.
 */
export async function GET() {
  await connection();

  const { supabase, denial } = await apiSession();
  if (denial) return denial;
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json(
      {
        data: null,
        error: {
          code: "not_authenticated",
          message: refusal("not_authenticated"),
        },
      },
      { status: 401, headers: { "cache-control": "no-store" } },
    );
  }

  const { data: patientRow, error: patientError } = await supabase
    .from("patients")
    .select("id")
    .eq("user_id", user.id)
    .is("merged_into", null)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (patientError) {
    return NextResponse.json(
      {
        data: null,
        error: {
          code: publicErrorCode(patientError.message),
          message: refusal(patientError.message),
        },
      },
      {
        status: refusalHttpStatus(patientError.message),
        headers: { "cache-control": "no-store" },
      },
    );
  }

  const patientId = (patientRow as { id?: string } | null)?.id;
  if (!patientId) {
    return NextResponse.json(
      {
        data: null,
        error: {
          code: "patient_not_found",
          message: refusal("patient_not_found"),
        },
      },
      { status: 404, headers: { "cache-control": "no-store" } },
    );
  }

  const { data: bundle, error: exportError } = await supabase.rpc("api_export_fhir_bundle", {
    p_patient_id: patientId, p_organization_id: null,
  });
  if (exportError || !isFhirBundle(bundle)) {
    const code = publicErrorCode(exportError?.message ?? "record_export_unavailable");
    return NextResponse.json({ data: null, error: { code, message: refusal(code) } }, {
      status: exportError ? refusalHttpStatus(code) : 502, headers: { "Cache-Control": "private, no-store" },
    });
  }
  return new Response(JSON.stringify(bundle, null, 2), {
    status: 200,
    headers: {
      "content-type": "application/fhir+json; charset=utf-8",
      "content-disposition": 'attachment; filename="wumi-health-record-fhir.json"',
      "cache-control": "no-store",
    },
  });
}
