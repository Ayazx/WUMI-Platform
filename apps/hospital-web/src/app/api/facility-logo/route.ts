import { selectedFacility } from "@/lib/facility-context";
import { createServerSupabase } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const query = new URL(request.url).searchParams;
  const revision = Number(query.get("v"));
  const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
  if (!Number.isSafeInteger(revision) || revision < 1) return new Response(null, { status: 404, headers });
  const client = await createServerSupabase();
  const facility = await selectedFacility(client);
  if (!facility || query.get("facility") !== facility.id) return new Response(null, { status: 404, headers });
  const { data } = await client.rpc("api_get_facility_logo", {
    p_facility_id: facility.id, p_revision: revision,
  });
  if (typeof data !== "string") return new Response(null, { status: 404, headers });
  return new Response(Uint8Array.from(Buffer.from(data, "base64")), {
    headers: { ...headers, "Content-Type": "image/png", "Content-Security-Policy": "default-src 'none'; sandbox" },
  });
}
