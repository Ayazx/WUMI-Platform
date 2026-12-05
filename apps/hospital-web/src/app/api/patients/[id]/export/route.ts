import { NextResponse } from "next/server";
import { refusal, refusalHttpStatus, publicErrorCode } from "@/lib/errors";
import { isFhirBundle, staffExportFormat } from "@/lib/record-export";
import { readFacilities, selectedFacility } from "@/lib/facility-context";
import { apiSession } from "@/lib/auth/api-session";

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
  const { supabase, denial } = await apiSession();
  if (denial) return denial;

  const [facility, memberships] = await Promise.all([selectedFacility(supabase), readFacilities(supabase)]);
  const format = staffExportFormat(facility?.organization_id, memberships);
  if (!facility || !format) {
    return NextResponse.json(
      { data: null, error: { code: "not_authorized", message: refusal("not_authorized") } },
      { status: 403 },
    );
  }

  const { data, error } = format === "fhir"
    ? await supabase.rpc("api_export_fhir_bundle", { p_patient_id: id, p_organization_id: facility.organization_id })
    : await supabase.rpc("api_export_patient_record", { p_patient_id: id });

  if (error) {
    return NextResponse.json(
      { data: null, error: { code: publicErrorCode(error.message), message: refusal(error.message) } },
      { status: refusalHttpStatus(error.message) },
    );
  }

  if (format === "fhir" ? !isFhirBundle(data) : !data || typeof data !== "object" || !data.patient) {
    return NextResponse.json({ data: null, error: { code: "record_export_unavailable", message: "The record export could not be verified." } }, { status: 502 });
  }
  const name = `wumi-${format}-${new Date().toISOString().slice(0, 10)}.json`;

  return new Response(JSON.stringify(data, null, 2), {
    headers: {
      "content-type": format === "fhir" ? "application/fhir+json; charset=utf-8" : "application/json; charset=utf-8",
      "content-disposition": `attachment; filename="${name}"`,
      "cache-control": "no-store",
    },
  });
}
