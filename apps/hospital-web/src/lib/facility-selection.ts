import { resolveOrganizationId, type FacilityRow } from "./dashboard-nav.ts";

/** A selected facility plus the `id` alias the workstation pages already use. */
export type SelectedFacility = FacilityRow & { id: string };

/**
 * Pure selection rule shared by pages, actions and route handlers.
 *
 * A cookie choice is honoured ONLY when it is still one of the caller's live
 * facilities; a forged or revoked id therefore never widens scope. With no
 * valid choice, exactly one facility resolves; zero or several fail closed.
 */
export function selectFacility(
  facilities: readonly FacilityRow[],
  cookieValue?: string | null,
): SelectedFacility | null {
  const chosen = cookieValue && facilities.find((row) => row.organization_id === cookieValue);
  const row = chosen ?? (() => {
    const id = resolveOrganizationId(facilities);
    return id ? facilities.find((f) => f.organization_id === id) : undefined;
  })();
  return row ? { ...row, id: row.organization_id } : null;
}

export class NoActiveFacilityError extends Error {
  readonly code = "not_authorized";

  constructor() {
    super("no active facility for this account");
    this.name = "NoActiveFacilityError";
  }
}
