"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Nav } from "@/components/nav";
import { Banner } from "@/components/ui/banner";
import { Button } from "@/components/ui/button";
import { refusal } from "@/lib/errors";

type Patient = {
  found: true;
  patient_id: string;
  app_id: string;
  given_name: string | null;
  family_name: string | null;
  gender: string | null;
  birth_date: string | null;
  claim_state: "unclaimed" | "already_active";
};

const age = (birth: string | null) => {
  if (!birth) return null;
  const years = Math.floor(
    (Date.now() - new Date(birth).getTime()) / (365.25 * 24 * 3600 * 1000),
  );
  return years >= 0 && years < 130 ? years : null;
};

const maskIdentifier = (raw: string) => {
  const digits = raw.replace(/\D/g, "");
  if (digits.length === 13) return `CNIC •••••-•••••${digits.slice(-4)}`;
  return raw ? `Card ${raw.slice(0, 4)}…` : "";
};

const titleCase = (s: string | null) =>
  s ? s.charAt(0).toUpperCase() + s.slice(1) : null;

export default function ReceptionPage() {
  // The form is a client component: until hydration the submit handler does not
  // exist, so the button stays disabled rather than reloading the page.
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);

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
      digits.length === 13 ? `cnic=${digits}` : `card=${encodeURIComponent(q)}`;
    const res = await fetch(`/api/v1/patients/lookup?${param}`);
    const body = await res.json();

    if (!res.ok) setError(refusal(body.error));
    else if (!body.patient?.found) setError("No record found for that identifier.");
    else setResult(body.patient as Patient);

    setBusy(false);
  }

  const name = result
    ? [result.given_name, result.family_name].filter(Boolean).join(" ") || "Unnamed patient"
    : "";
  const years = result ? age(result.birth_date) : null;

  return (
    <main className="min-h-screen bg-surface p-8 text-ink">
      <Nav />
      <h1 className="text-2xl font-semibold">Patient lookup</h1>
      <p className="mt-1 mb-6 max-w-2xl text-sm text-ink-3">
        Scan a health card, or type the 13 digits of a CNIC. Nothing is shown
        until a patient matches.
      </p>

      <form onSubmit={search} className="flex max-w-2xl flex-wrap items-end gap-2">
        <div className="min-w-64 flex-1">
          <label htmlFor="identifier" className="mb-1 block text-xs uppercase tracking-wide text-ink-4">
            CNIC or card
          </label>
          <input
            id="identifier"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="33300-1234567-8"
            inputMode="numeric"
            autoComplete="off"
            className="w-full rounded-[var(--radius-sm)] border border-line-strong bg-raised px-3 py-2 text-sm text-ink placeholder:text-ink-4"
          />
        </div>
        <Button type="submit" variant="primary" disabled={!ready || busy || query.trim() === ""}>
          {busy ? "Searching…" : "Search"}
        </Button>
      </form>

      <div className="mt-6 max-w-2xl" aria-live="polite">
        {error && <Banner tone="warn">{error}</Banner>}

        {result && (
          <section className="rounded-[var(--radius-md)] border border-line bg-raised p-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-lg font-semibold">{name}</h2>
                <p className="mt-1 font-mono text-xs text-ink-3">{result.app_id}</p>
              </div>
              <span
                className={`rounded border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
                  result.claim_state === "unclaimed"
                    ? "border-warn/40 bg-warn-surface text-warn"
                    : "border-success/40 bg-success-surface text-success"
                }`}
              >
                {result.claim_state === "unclaimed" ? "App not claimed" : "App active"}
              </span>
            </div>

            <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-2 text-sm sm:grid-cols-3">
              <div>
                <dt className="text-xs uppercase tracking-wide text-ink-4">Identifier</dt>
                <dd className="mt-0.5 text-ink-2">{maskIdentifier(query)}</dd>
              </div>
              <div>
                <dt className="text-xs uppercase tracking-wide text-ink-4">Sex</dt>
                <dd className="mt-0.5 text-ink-2">{titleCase(result.gender) ?? "—"}</dd>
              </div>
              <div>
                <dt className="text-xs uppercase tracking-wide text-ink-4">Age</dt>
                <dd className="mt-0.5 text-ink-2">
                  {years === null ? "—" : `${years} yrs`}
                </dd>
              </div>
            </dl>

            <div className="mt-5 flex flex-wrap gap-2">
              <Link
                href={`/patients/${result.patient_id}`}
                className="inline-flex items-center rounded-[var(--radius-sm)] bg-accent px-3 py-1.5 text-xs font-semibold text-white hover:bg-accent-hover"
              >
                Open chart →
              </Link>
              <Link
                href={`/schedule?q=${encodeURIComponent(query.trim())}`}
                className="inline-flex items-center rounded-[var(--radius-sm)] border border-line-strong px-3 py-1.5 text-xs text-ink-2 hover:bg-surface"
              >
                Book a visit
              </Link>
            </div>
          </section>
        )}

        {!result && !error && (
          <p className="rounded-[var(--radius-md)] border border-dashed border-line p-5 text-sm text-ink-4">
            No patient loaded. The record appears here after a match.
          </p>
        )}
      </div>
    </main>
  );
}
