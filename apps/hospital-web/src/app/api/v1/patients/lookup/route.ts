import { NextResponse } from "next/server";
import { refusal, refusalHttpStatus, publicErrorCode } from "@/lib/errors";
import { selectedFacility } from "@/lib/facility-context";
import { apiSession } from "@/lib/auth/api-session";

/**
 * POST /api/v1/patients/lookup — { cnic?, card? }
 * Thin wrapper over the audited RPC; accepts identifiers in the JSON body so
 * raw CNICs and card tokens never appear in URLs or server access logs.
 */
export async function POST(request: Request) {
  const { supabase, denial } = await apiSession();
  if (denial) return denial;
  const facility = await selectedFacility(supabase);
  if (!facility) {
    return NextResponse.json(
      { data: null, error: { code: "not_authorized", message: refusal("not_authorized") } },
      { status: 403 },
    );
  }

  let body: { cnic?: unknown; card?: unknown } = {};
  try {
    const value: unknown = await request.json();
    if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("invalid_argument");
    body = value as { cnic?: unknown; card?: unknown };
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
      { data: null, error: { code: publicErrorCode(error.message), message: refusal(error.message) } },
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
