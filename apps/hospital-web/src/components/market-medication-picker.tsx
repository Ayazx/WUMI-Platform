"use client";

import { useEffect, useId, useState } from "react";
import { searchMarketMedications } from "@/app/(shell)/patients/[id]/market-medications";
import { catalogSearchError, type MarketMedication } from "@/lib/market-medications";

type SearchResponse = Awaited<ReturnType<typeof searchMarketMedications>>;

export function MarketMedicationPicker({
  encounterId,
  onSelect,
  selected,
}: {
  encounterId: string;
  onSelect: (product: MarketMedication | null) => void;
  selected: MarketMedication | null;
}) {
  const searchId = useId();
  const [query, setQuery] = useState("");
  const [completed, setCompleted] = useState<{ query: string; response: SearchResponse }>();
  const searchQuery = query.trim();

  useEffect(() => {
    if (searchQuery.length < 2) return;
    let current = true;
    const timer = window.setTimeout(async () => {
      const response = await searchMarketMedications(encounterId, searchQuery)
        .catch(() => catalogSearchError);
      if (current) setCompleted({ query: searchQuery, response });
    }, 250);

    return () => {
      current = false;
      window.clearTimeout(timer);
    };
  }, [encounterId, searchQuery]);

  const response = completed?.query === searchQuery ? completed.response : null;
  const products = response?.status === "verified" && !selected ? response.products : [];
  const status = searchQuery.length < 2
    ? "Type at least two characters to check the verified market catalog."
    : response?.status === "unavailable"
    ? `A verified ${response.countryCode ? response.countryCode + " " : ""}market catalog is unavailable. The generic formulary remains separate.`
    : response?.status === "error"
      ? "The market catalog could not be checked. Try searching again or ask the facility pharmacist to verify the product."
      : response?.status === "verified"
        ? `${response.countryCode} market · ${response.authority}${
            selected ? "." : products.length ? `. ${products.length} matches.` : ". No matching registered products."
          }`
        : "Checking the market catalog…";

  return (
    <fieldset className="min-w-0 space-y-2 rounded-[var(--radius-sm)] border border-line-strong p-3">
      <legend className="px-1 text-sm font-semibold text-ink">Registered product</legend>
      <label htmlFor={searchId} className="block text-sm font-medium text-ink">Search by generic, brand, or registration</label>
      <input
        type="search"
        id={searchId}
        value={query}
        maxLength={80}
        autoComplete="off"
        onChange={(event) => {
          onSelect(null);
          setQuery(event.target.value);
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter") event.preventDefault();
        }}
        className="w-full rounded-[var(--radius-sm)] border border-line-strong bg-sunken px-3 py-2 text-sm text-ink"
      />
      <p aria-live="polite" className="text-sm text-ink-2">{status}</p>
      {products.length > 0 && (
        <ul aria-label="Registered products" className="max-h-56 space-y-1 overflow-y-auto">
          {products.map((product) => (
            <li key={product.id}>
              <button
                type="button"
                onClick={() => onSelect(product)}
                className="w-full rounded-[var(--radius-sm)] border border-line-strong bg-raised px-3 py-2 text-left text-sm text-ink"
              >
                <span className="block break-words font-medium">{product.display}</span>
                <span className="block text-xs text-ink-2">Registration {product.registrationId} · Catalog {product.sourceVersion}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {selected && (
        <div className="space-y-2 text-sm text-ink">
          <p className="break-words font-semibold">{selected.display}</p>
          <p>Registration {selected.registrationId} · Catalog {selected.sourceVersion}. Confirm stock with the pharmacy.</p>
          <button type="button" onClick={() => onSelect(null)} className="font-medium text-accent underline">Clear registered product</button>
        </div>
      )}
    </fieldset>
  );
}
