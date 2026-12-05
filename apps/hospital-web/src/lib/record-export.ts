/** Keep the existing scoped JSON format where the backend can resolve a single facility. */
export function staffExportFormat(selectedId: string | undefined, memberships: readonly { organization_id: string }[]) {
  if (!selectedId || !memberships.some(row => row.organization_id === selectedId)) return null;
  return memberships.every(row => row.organization_id === selectedId) ? "record" : "fhir";
}

export function isFhirBundle(value: unknown): boolean {
  if (!value || typeof value !== "object" || !("resourceType" in value) || value.resourceType !== "Bundle") return false;
  return "entry" in value && Array.isArray(value.entry) && value.entry.some(entry => entry?.resource?.resourceType === "Patient");
}
