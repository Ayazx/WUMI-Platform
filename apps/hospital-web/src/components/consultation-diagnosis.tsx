"use client";

import { useEffect, useState, type KeyboardEvent } from "react";
import {
  diagnosisOptionValue,
  diagnosisSystemLabel,
  ICD10_SYSTEM,
} from "@/lib/diagnosis-codes.mjs";

export type DiagnosisEntry = { code: string; display: string; system?: string; aliases?: string[] };

const MIN_SERVER_QUERY = 2;
const SEARCH_DEBOUNCE_MS = 250;
const MAX_OPTIONS = 25;

function sameEntry(a: DiagnosisEntry, b: DiagnosisEntry) {
  return diagnosisOptionValue(a) === diagnosisOptionValue(b);
}

/**
 * Diagnosis picker: plain words or a code, across ICD-10, ICD-10-CM and ICD-11. Typing two or more
 * characters asks the server; Enter in the search box picks the top match (it never submits the form).
 * The <select> stays the labelled control that the form submits.
 */
export function ConsultationDiagnosis({ entries, inputClass, search }: {
  entries: DiagnosisEntry[];
  inputClass: string;
  search: (query: string) => Promise<DiagnosisEntry[]>;
}) {
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<DiagnosisEntry | null>(null);
  const [found, setFound] = useState<{ query: string; items: DiagnosisEntry[] } | null>(null);
  const normalized = query.trim();
  const serverSearch = normalized.length >= MIN_SERVER_QUERY;

  useEffect(() => {
    if (!serverSearch) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      search(normalized)
        .then((items) => { if (!cancelled) setFound({ query: normalized, items }); })
        .catch(() => { if (!cancelled) setFound({ query: normalized, items: [] }); });
    }, SEARCH_DEBOUNCE_MS);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [normalized, serverSearch, search]);

  const lowered = normalized.toLowerCase();
  const localMatches = entries.filter((entry) => [entry.code, entry.display, ...(entry.aliases ?? [])]
    .some((part) => part.toLowerCase().includes(lowered)));
  const matches = serverSearch
    ? (found?.query === normalized ? found.items : [])
    : localMatches;
  const options = matches.slice(0, MAX_OPTIONS);
  if (picked && !options.some((entry) => sameEntry(entry, picked))) options.unshift(picked);
  const listed = Boolean(normalized && matches.length);
  const noMatch = serverSearch && found?.query === normalized && found.items.length === 0;

  function pick(entry: DiagnosisEntry | null) {
    setPicked(entry);
  }

  function onSearchKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing || event.key !== "Enter") return;
    event.preventDefault();
    const top = matches[0];
    if (top) pick(top);
  }
  return (
    <div className="grid gap-2">
      <label htmlFor="diagnosis-search" className="text-sm font-medium text-ink-2">Find a diagnosis by name or code</label>
      <input
        id="diagnosis-search"
        type="search"
        className={inputClass}
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
          setPicked(null);
        }}
        onKeyDown={onSearchKeyDown}
        placeholder="Type two letters or a code. Enter picks the top match."
        autoComplete="off"
      />
      <label htmlFor="icd10-diagnosis" className="text-sm font-medium text-ink-2">Diagnosis code</label>
      <select
        id="icd10-diagnosis"
        name="diagnosis"
        required
        value={picked ? diagnosisOptionValue(picked) : ""}
        // While searching, show the matches as an open list: a closed dropdown hid them, so typing looked like it did nothing.
        size={listed ? Math.min(options.length + 1, 8) : undefined}
        className={inputClass}
        onChange={(event) => pick(options.find((entry) => diagnosisOptionValue(entry) === event.target.value) ?? null)}
      >
        <option value="">Choose a diagnosis</option>
        {options.map((entry) => (
          <option key={`${entry.system ?? ICD10_SYSTEM}|${entry.code}`} value={diagnosisOptionValue(entry)}>
            {entry.code} — {entry.display} ({diagnosisSystemLabel(entry.system ?? ICD10_SYSTEM)})
          </option>
        ))}
      </select>
      {!entries.length && !serverSearch ? <p role="status" className="text-sm text-ink-3">The diagnosis catalog is unavailable. Record the clinical assessment in the note or retry after refreshing.</p>
        : noMatch ? <p role="status" className="text-sm text-ink-3">No matching diagnosis. Try another name or code.</p> : null}
    </div>
  );
}
