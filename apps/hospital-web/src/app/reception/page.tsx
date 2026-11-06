"use client";

import { useEffect, useState } from "react";
import { Nav } from "@/components/nav";

type Patient = Record<string, unknown>;

export default function ReceptionPage() {
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => setHydrated(true), []);
  const [query, setQuery] = useState("");
  const [result, setResult] = useState<Patient | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function search(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setResult(null);

    // A 13-digit value is a CNIC; anything else is a scanned card's opaque token.
    const q = query.trim();
    const digits = q.replace(/\D/g, "");
    const param =
      digits.length === 13
        ? `cnic=${digits}`
        : `card=${encodeURIComponent(q)}`;
    const res = await fetch(`/api/v1/patients/lookup?${param}`);
    const body = await res.json();

    if (!res.ok) setError(body.error ?? "Lookup failed");
    else if (!body.patient) setError("No record found for that identifier.");
    else setResult(body.patient as Patient);

    setBusy(false);
  }

  return (
    <main className="min-h-screen bg-slate-950 p-8 text-slate-100">
      <Nav />
      <p className="text-xs font-medium uppercase tracking-[0.2em] text-teal-400">
        Reception · js {hydrated ? "ready" : "off"}
      </p>
      <h1 className="mt-1 mb-6 text-2xl font-semibold">Patient lookup</h1>

      <form onSubmit={search} className="flex max-w-2xl gap-2">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="CNIC 33300-1234567-8 or card WMH-XXXXXXXX"
          className="flex-1 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm outline-none focus:border-teal-500"
        />
        <button
          disabled={busy}
          className="rounded-lg bg-teal-600 px-4 py-2 text-sm font-semibold disabled:opacity-50"
        >
          {busy ? "Searching…" : "Search"}
        </button>
      </form>

      {error && (
        <p className="mt-6 max-w-2xl rounded-lg border border-amber-900 bg-amber-950/40 px-3 py-2 text-sm text-amber-300">
          {error}
        </p>
      )}

      {result && (
        <pre className="mt-6 max-w-2xl overflow-x-auto rounded-xl border border-slate-800 bg-slate-900 p-4 text-xs text-slate-300">
          {JSON.stringify(result, null, 2)}
        </pre>
      )}
    </main>
  );
}
