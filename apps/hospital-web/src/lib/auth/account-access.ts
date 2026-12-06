import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

export type AccountSurface = "staff" | "patient";

export function accountSecurityPath(surface: AccountSurface) {
  return surface === "staff" ? "/staff/profile" : "/patient/security";
}

export async function allowAccountChanges(client: SupabaseClient, surface: AccountSurface) {
  const access = await readAccountAccess(client);
  return access === "staff" || (surface === "patient" && access === "patient");
}

export async function readAccountAccess(client: SupabaseClient) {
  const { data, error } = await client.rpc("api_workstation_account_access");
  return error ? "denied" : data;
}
