import type { SupabaseClient } from "@supabase/supabase-js";

export type FacilityBranding = {
  theme: "dark" | "light" | "sky" | "navy" | null;
  has_logo: boolean;
  revision: number;
};

export async function readFacilityBranding(client: SupabaseClient, facilityId: string) {
  const result = await client.rpc("api_get_facility_branding", { p_facility_id: facilityId });
  return { branding: result.data as FacilityBranding | null, available: !result.error };
}
