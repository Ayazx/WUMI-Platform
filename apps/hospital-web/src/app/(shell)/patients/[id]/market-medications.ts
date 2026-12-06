"use server";

import { selectedFacility } from "@/lib/facility-context";
import { catalogSearchError, readMarketMedicationSearch } from "@/lib/market-medications";
import { createServerSupabase } from "@/lib/supabase/server";

export async function searchMarketMedications(encounterId: string, query: string) {
  const supabase = await createServerSupabase();
  const facility = await selectedFacility(supabase);
  if (!facility) return catalogSearchError;

  const { data, error } = await supabase.rpc("api_search_market_medications", {
    p_encounter_id: encounterId,
    p_query: query,
  });
  return error ? catalogSearchError : readMarketMedicationSearch(data);
}
