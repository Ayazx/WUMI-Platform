import { NextResponse } from "next/server";
import { selectedFacility } from "@/lib/facility-context";
import { createServerSupabase } from "@/lib/supabase/server";

/** GET /api/v1/worklist — the clinician worklist, scoped by the RPC. */
export async function GET() {
  const supabase = await createServerSupabase();
  const facility = await selectedFacility(supabase);
  if (!facility) return NextResponse.json({ error: "not_authorized" }, { status: 403 });
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const { data, error } = await supabase.rpc("api_get_clinician_worklist", {
    p_organization_id: facility.organization_id,
  });

  if (error) {
    const status = error.code === "42501" ? 403 : 400;
    return NextResponse.json({ error: error.message }, { status });
  }

  return NextResponse.json({ items: data ?? [] });
}
