"use client";

import { useState } from "react";

export type DiagnosisEntry = { code: string; display: string; aliases?: string[] };

export function ConsultationDiagnosis({ entries, inputClass }: { entries: DiagnosisEntry[]; inputClass: string }) {
  const [query, setQuery] = useState("");
  const [selection, setSelection] = useState("");
  const normalized = query.trim().toLowerCase();
  const matching = entries.filter((entry) => [entry.code, entry.display, ...(entry.aliases ?? [])]
    .some((part) => part.toLowerCase().includes(normalized)));
  const selected = entries.find((entry) => entry.code === selection);
  const options = matching.slice(0, 25);
  if (selected && !options.some((entry) => entry.code === selected.code)) options.unshift(selected);
  const listed = Boolean(normalized && matching.length);
  return (
    <div className="grid gap-2">
      <label htmlFor="diagnosis-search" className="text-sm font-medium text-ink-2">Find an ICD-10 diagnosis</label>
      <input
        id="diagnosis-search"
        type="search"
        className={inputClass}
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
          setSelection("");
        }}
        placeholder="Search by name or code"
        autoComplete="off"
      />
      <label htmlFor="icd10-diagnosis" className="text-sm font-medium text-ink-2">ICD-10 diagnosis</label>
      <select
        id="icd10-diagnosis"
        name="diagnosis"
        required
        value={selected ? `${selected.code}|${selected.display}` : ""}
        // While searching, show the matches as an open list: a closed dropdown hid them, so typing looked like it did nothing.
        size={listed ? Math.min(options.length + 1, 8) : undefined}
        className={inputClass}
        onChange={(event) => setSelection(event.target.value.split("|")[0] ?? "")}
      >
        <option value="">Choose a diagnosis</option>
        {options.map(({ code, display }) => <option key={code} value={`${code}|${display}`}>{code} — {display}</option>)}
      </select>
      {!entries.length ? <p role="status" className="text-sm text-ink-3">The diagnosis catalog is unavailable. Record the clinical assessment in the note or retry after refreshing.</p>
        : normalized && !matching.length ? <p role="status" className="text-sm text-ink-3">No matching diagnosis. Try another name or code.</p> : null}
    </div>
  );
}
