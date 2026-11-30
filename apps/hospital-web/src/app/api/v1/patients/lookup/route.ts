import { NextResponse } from "next/server";
import { refusal, refusalHttpStatus } from "@/lib/errors";
import { selectedFacility } from "@/lib/facility-context";
import { createServerSupabase } from "@/lib/supabase/server";

/**
 * POST /api/v1/patients/lookup — { cnic?, card? }
 * Thin wrapper over the audited RPC; accepts identifiers in the JSON body so
 * raw CNICs and card tokens never appear in URLs or server access logs.
 */
export async function POST(request: Request) {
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

  let body: { cnic?: unknown; card?: unknown } = {};
  try {
    body = (await request.json()) as { cnic?: unknown; card?: unknown };
  } catch {
    return NextResponse.json(
      { data: null, error: { code: "invalid_argument", message: refusal("invalid_argument") } },
      { status: 400 },
    );
  }

  const cnic = typeof body.cnic === "string" ? body.cnic.trim() || null : null;
  const card = typeof body.card === "string" ? body.card.trim() || null : null;

  if (!cnic && !card) {
    return NextResponse.json(
      {
        data: null,
        error: { code: "lookup_input_required", message: refusal("lookup_input_required") },
      },
      { status: 400 },
    );
  }

  const { data, error } = await supabase.rpc("api_lookup_patient", {
    p_cnic: cnic,
    p_card_token: card,
  });

  if (error) {
    return NextResponse.json(
      { data: null, error: { code: error.message, message: refusal(error.message) } },
      { status: refusalHttpStatus(error.message) },
    );
  }

  return NextResponse.json({ data: { patient: data }, error: null });
}

export async function GET() {
  return NextResponse.json(
    {
      data: null,
      error: {
        code: "method_not_allowed",
        message: "Use POST with a JSON body so identifiers stay out of URLs.",
      },
    },
    { status: 405 },
  );
}
