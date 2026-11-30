import { NextResponse } from "next/server";
import { ACTIVE_ORG_COOKIE, CONTEXT_COOKIES } from "@/lib/facility-context";
import { createServerSupabase } from "@/lib/supabase/server";

export async function POST(request: Request) {
  const supabase = await createServerSupabase();
  await supabase.auth.signOut();
  const response = NextResponse.redirect(new URL("/login", request.url), { status: 303 });
  response.cookies.delete(ACTIVE_ORG_COOKIE);
  for (const name of CONTEXT_COOKIES) response.cookies.delete(name);
  return response;
}
