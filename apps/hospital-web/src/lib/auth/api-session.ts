import { NextResponse } from "next/server";
import { createAuthSupabase } from "@/lib/supabase/server";
import { sessionGate } from "./session";

export async function apiSession() {
  const supabase = await createAuthSupabase();
  const gate = await sessionGate(supabase);
  if (gate === "allowed") return { supabase, denial: null };
  const status = gate === "mfa" ? 403 : gate === "unavailable" ? 503 : 401;
  const code = gate === "mfa" ? "mfa_required" : gate === "unavailable" ? "authentication_unavailable" : "not_authenticated";
  return { supabase, denial: NextResponse.json({ data: null, error: { code, message: gate === "mfa" ? "Verify your authenticator to continue." : gate === "unavailable" ? "Authentication could not be verified." : "Sign in to continue." } }, { status, headers: { "Cache-Control": "private, no-store" } }) };
}
