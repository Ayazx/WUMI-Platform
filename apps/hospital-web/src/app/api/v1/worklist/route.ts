import { NextResponse } from "next/server";
import { refusal, refusalHttpStatus, publicErrorCode } from "@/lib/errors";
import { selectedFacility } from "@/lib/facility-context";
import { apiSession } from "@/lib/auth/api-session";

/** GET /api/v1/worklist — the clinician worklist, scoped by the active facility. */
export async function GET() {
  const { supabase, denial } = await apiSession();
  if (denial) return denial;
  const facility = await selectedFacility(supabase);
  if (!facility) {
    return NextResponse.json(
      { data: null, error: { code: "not_authorized", message: refusal("not_authorized") } },
      { status: 403 },
    );
  }

  const { data, error } = await supabase.rpc("api_get_clinician_worklist", {
    p_organization_id: facility.organization_id,
  });

  if (error) {
    return NextResponse.json(
      { data: null, error: { code: publicErrorCode(error.message), message: refusal(error.message) } },
      { status: refusalHttpStatus(error.message) },
    );
  }

  return NextResponse.json({ data: { items: data ?? [] }, error: null });
}
