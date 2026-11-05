import { NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";

/**
 * GET /api/v1/patients/lookup?cnic=… or ?card=…
 * Thin wrapper over the audited RPC the mobile app already uses — the lookup
 * rules (masking, permission checks, audit) stay in the database.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const cnic = url.searchParams.get("cnic")?.trim() || null;
  const card = url.searchParams.get("card")?.trim() || null;

  if (!cnic && !card) {
    return NextResponse.json(
      { error: "cnic or card is required" },
      { status: 400 },
    );
  }

  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const { data, error } = await supabase.rpc("api_lookup_patient", {
    p_cnic: cnic,
    p_card_token: card,
  });

  if (error) {
    const status = error.code === "42501" ? 403 : 400;
    return NextResponse.json({ error: error.message }, { status });
  }

  return NextResponse.json({ patient: data });
}
