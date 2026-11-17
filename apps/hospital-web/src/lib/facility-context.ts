import { cookies } from "next/headers";
import type { SupabaseClient } from "@supabase/supabase-js";

import { readMyFacilities, resolveOrganizationId, type FacilityRow } from "./dashboard-nav";

/** ADR-0016 S-5 — the explicit active facility, chosen from the caller's own memberships. */
export const ACTIVE_ORG_COOKIE = "wumi_active_org";

/** Patient-scoped context that must not survive a facility switch. */
export const CONTEXT_COOKIES = [
  "wumi_patient_id",
  "wumi_encounter_id",
  "wumi_invoice_id",
  "wumi_inbox_selection",
] as const;

export async function readFacilities(supabase: SupabaseClient): Promise<FacilityRow[]> {
  return readMyFacilities(supabase);
}

/**
 * One source of truth for the active org: a cookie choice that is still valid
 * for this caller, else the sole membership. Several facilities with no choice
 * fail closed — never a silent first pick (C-8, TI-01).
 */
export async function activeOrganization(
  facilities: readonly FacilityRow[],
): Promise<string | null> {
  const chosen = (await cookies()).get(ACTIVE_ORG_COOKIE)?.value;
  if (chosen && facilities.some((row) => row.organization_id === chosen)) return chosen;
  return resolveOrganizationId(facilities);
}
