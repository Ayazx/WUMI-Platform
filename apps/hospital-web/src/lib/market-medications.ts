export type MarketMedication = {
  id: string;
  display: string;
  countryCode: string;
  registrationId: string;
  route: string;
  sourceVersion: string;
  selectionSignature: string;
};

type MarketSearchResult =
  | { status: "verified"; countryCode: string; authority: string; products: MarketMedication[] }
  | { status: "unavailable"; countryCode: string | null }
  | { status: "error" };

export const catalogSearchError: MarketSearchResult = { status: "error" };

export function readMarketMedicationSearch(data: unknown): MarketSearchResult {
  if (!data || typeof data !== "object") return catalogSearchError;
  const response = data as Record<string, unknown>;
  const countryCode = typeof response.country_code === "string" ? response.country_code : null;
  if (response.status === "unavailable") return { status: "unavailable", countryCode };
  if (
    response.status !== "verified" ||
    !countryCode ||
    typeof response.authority !== "string" ||
    !Array.isArray(response.products)
  ) return catalogSearchError;

  const products: MarketMedication[] = [];
  for (const item of response.products) {
    if (
      typeof item?.id !== "string" ||
      typeof item.display !== "string" ||
      typeof item.registration_id !== "string" ||
      typeof item.route !== "string" ||
      typeof item.source_version !== "string" ||
      typeof item.selection_signature !== "string" ||
      item.country_code !== countryCode
    ) return catalogSearchError;
    products.push({
      id: item.id,
      display: item.display,
      countryCode,
      registrationId: item.registration_id,
      route: item.route,
      sourceVersion: item.source_version,
      selectionSignature: item.selection_signature,
    });
  }
  return { status: "verified", countryCode, authority: response.authority, products };
}
