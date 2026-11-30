import { redirect } from "next/navigation";
import type { SupabaseClient } from "@supabase/supabase-js";
import { requireActiveFacility } from "./facility-context";
import { NoActiveFacilityError, type SelectedFacility } from "./facility-selection";

/**
 * Resolves the active facility for a Server Action, redirecting to `fallbackPath`
 * with `?err=not_authorized` when the caller has no valid active facility.
 */
export async function requireFacilityOrRedirect(
  supabase: SupabaseClient,
  fallbackPath: string,
): Promise<SelectedFacility> {
  try {
    return await requireActiveFacility(supabase);
  } catch (err) {
    if (err instanceof NoActiveFacilityError) {
      const sep = fallbackPath.includes("?") ? "&" : "?";
      redirect(`${fallbackPath}${sep}err=not_authorized`);
    }
    throw err;
  }
}
