import { NextResponse } from "next/server";
import { refusal, refusalHttpStatus } from "@/lib/errors";
import { selectedFacility } from "@/lib/facility-context";
import { createServerSupabase } from "@/lib/supabase/server";

/** GET /api/v1/worklist — the clinician worklist, scoped by the active facility. */
export async function GET() {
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

  const { data, error } = await supabase.rpc("api_get_clinician_worklist", {
    p_organization_id: facility.organization_id,
  });

  if (error) {
    return NextResponse.json(
      { data: null, error: { code: error.message, message: refusal(error.message) } },
      { status: refusalHttpStatus(error.message) },
    );
  }

  return NextResponse.json({ data: { items: data ?? [] }, error: null });
}
