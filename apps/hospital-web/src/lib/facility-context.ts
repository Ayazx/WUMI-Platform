import { cache } from "react";
import { cookies } from "next/headers";
import type { SupabaseClient } from "@supabase/supabase-js";

import {
  readDashboardCapabilities,
  readMyFacilitiesResult,
  type Capabilities,
  type FacilitiesResult,
  type FacilityRow,
} from "./dashboard-nav";
import {
  NoActiveFacilityError,
  selectFacility,
  type SelectedFacility,
} from "./facility-selection";
import { createServerSupabase } from "./supabase/server";

/** ADR-0016 S-5 — the explicit active facility, chosen from the caller's own memberships. */
export const ACTIVE_ORG_COOKIE = "wumi_active_org";

/** Patient-scoped context that must not survive a facility switch. */
export const CONTEXT_COOKIES = [
  "wumi_patient_id",
  "wumi_schedule_patient",
  "wumi_encounter_id",
  "wumi_invoice_id",
  "wumi_inbox_selection",
] as const;

const getCachedFacilitiesResult = cache(async (): Promise<FacilitiesResult> => {
  const supabase = await createServerSupabase();
  return readMyFacilitiesResult(supabase);
});

const getCachedUserId = cache(async (): Promise<string | null> => {
  const supabase = await createServerSupabase();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();
  if (error || !user?.id) return null;
  return user.id;
});

const getCachedCapabilities = cache(
  async (organizationId: string): Promise<Capabilities | null> => {
    const [supabase, userId] = await Promise.all([
      createServerSupabase(),
      getCachedUserId(),
    ]);
    return readDashboardCapabilities(supabase, organizationId, { userId });
  },
);

export async function readFacilitiesResult(): Promise<FacilitiesResult> {
  return getCachedFacilitiesResult();
}

export async function readFacilities(_supabase?: SupabaseClient): Promise<FacilityRow[]> {
  void _supabase;
  const { facilities } = await getCachedFacilitiesResult();
  return facilities;
}

export async function readCachedDashboardCapabilities(
  organizationId: string,
): Promise<Capabilities | null> {
  return getCachedCapabilities(organizationId);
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
  return selectFacility(facilities, chosen)?.organization_id ?? null;
}

/** The authoritative selected facility for a READ. Null is a fail-closed state. */
export async function selectedFacility(
  supabase: SupabaseClient,
): Promise<SelectedFacility | null> {
  const facilities = await readFacilities(supabase);
  const chosen = (await cookies()).get(ACTIVE_ORG_COOKIE)?.value;
  return selectFacility(facilities, chosen);
}

/**
 * The authoritative selected facility for a WRITE. A caller with zero, several
 * unresolved, forged or revoked facilities gets a named refusal instead of a
 * client-supplied or first-row organization id.
 */
export async function requireActiveFacility(
  supabase: SupabaseClient,
): Promise<SelectedFacility> {
  const facility = await selectedFacility(supabase);
  if (!facility) throw new NoActiveFacilityError();
  return facility;
}

/** Facility master detail (timezone) for pages that render local times. */
export async function selectedFacilityDetail(
  supabase: SupabaseClient,
): Promise<{ id: string; name: string; timezone: string; type: string | null } | null> {
  const facility = await selectedFacility(supabase);
  if (!facility) return null;
  const { data } = await supabase
    .from("facilities")
    .select("id, name, timezone, type")
    .eq("id", facility.organization_id)
    .maybeSingle();
  return (data as { id: string; name: string; timezone: string; type: string | null } | null) ?? null;
}
