import { NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";

/** GET /api/v1/worklist — the clinician worklist, scoped by the RPC. */
export async function GET(request: Request) {
  const org = new URL(request.url).searchParams.get("organizationId") || null;

  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const { data, error } = await supabase.rpc("api_get_clinician_worklist", {
    p_organization_id: org,
  });

  if (error) {
    const status = error.code === "42501" ? 403 : 400;
    return NextResponse.json({ error: error.message }, { status });
  }

  return NextResponse.json({ items: data ?? [] });
}
