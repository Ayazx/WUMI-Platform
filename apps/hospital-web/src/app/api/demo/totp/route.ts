import { connection, NextResponse } from "next/server";
import { getDemoTotpForEmail, isDemoTotpEnabled } from "@/lib/demo-totp";
import { createServerSupabase } from "@/lib/supabase/server";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, max-age=0",
};

export async function GET() {
  await connection();

  if (!isDemoTotpEnabled()) {
    return NextResponse.json(
      { enabled: false },
      { status: 200, headers: NO_STORE_HEADERS },
    );
  }

  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const result = getDemoTotpForEmail(user?.email);
  if (!result) {
    return NextResponse.json(
      { enabled: false },
      { status: 200, headers: NO_STORE_HEADERS },
    );
  }

  return NextResponse.json(
    {
      enabled: true,
      email: result.email,
      code: result.code,
      secondsRemaining: result.secondsRemaining,
      period: result.period,
    },
    { status: 200, headers: NO_STORE_HEADERS },
  );
}
