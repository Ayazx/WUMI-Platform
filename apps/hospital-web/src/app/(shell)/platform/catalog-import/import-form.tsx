"use client";

import { useActionState, useEffect, useId, useMemo, useState } from "react";
import { CheckCircle2, FileCheck2, FlaskConical, ShieldAlert, UploadCloud } from "lucide-react";
import { Banner } from "@/components/ui/banner";
import { SubmitButton } from "@/components/ui/submit-button";
import { dryRunCatalogSnapshot, publishCatalogSnapshot, type ImportState } from "./actions";
import { catalogRefusal, rowError } from "./copy";
import {
  COUNTRY_AUTHORITIES,
  MAX_SNAPSHOT_BYTES,
  type RowError,
  isDigest,
  normalizeDigest,
  parseSnapshot,
  sha256Hex,
} from "./snapshot";

const INPUT =
  "w-full rounded-[var(--radius-sm)] border border-line-strong bg-surface px-3 py-2 text-sm text-ink placeholder:text-ink-4 focus:border-accent-ink";
const LABEL = "grid gap-1.5 text-sm font-medium text-ink-2";
const COUNTRY_NAMES: Record<string, string> = { PK: "Pakistan", US: "United States" };
type Sequenced = ImportState & { seq?: number };
const initial: Sequenced = {};

function ErrorTable({ errors, total, caption }: { errors: RowError[]; total: number; caption: string }) {
  return (
    <div className="mt-3 overflow-x-auto" tabIndex={0} role="region" aria-label={caption}>
      <table className="w-full border-collapse text-left text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="border-b border-line text-xs uppercase tracking-wide text-ink-3">
            <th scope="col" className="px-3 py-2 font-medium">Row</th>
            <th scope="col" className="px-3 py-2 font-medium">Field</th>
            <th scope="col" className="px-3 py-2 font-medium">Problem</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {errors.map((e, i) => (
            <tr key={`${e.row}-${e.field}-${i}`}>
              <td className="px-3 py-2 font-mono tabular-nums text-ink">{e.row === 0 ? "Snapshot" : e.row}</td>
              <td className="px-3 py-2 font-mono text-xs text-ink-2">{e.field}</td>
              <td className="px-3 py-2 text-ink-2">
                {rowError(e.code)} <span className="font-mono text-xs text-ink-3">({e.code})</span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {total > errors.length && (
        <p className="mt-2 text-xs text-ink-3">Showing the first {errors.length} of {total} problems.</p>
      )}
    </div>
  );
}

export function CatalogImportForm() {
  const ids = useId();
  const [country, setCountry] = useState("PK");
  const [format, setFormat] = useState<"json" | "csv">("json");
  const [text, setText] = useState("");
  const [expected, setExpected] = useState("");
  const [meta, setMeta] = useState({ sourceUrl: "", sourceVersion: "", validUntil: "" });
  // Keyed by the text it was computed from, so a stale digest is never shown as current.
  const [hashed, setHashed] = useState({ text: "", digest: "" });
  const [fileNote, setFileNote] = useState("");
  // Each result carries a sequence number; the select and radios remount with it, so after React's
  // post-action form reset they still show the kept choice.
  const [dry, dryAction] = useActionState(
    async (prev: Sequenced, fd: FormData) => ({ ...(await dryRunCatalogSnapshot(prev, fd)), seq: (prev.seq ?? 0) + 1 }),
    initial,
  );
  const [pub, pubAction] = useActionState(
    async (prev: Sequenced, fd: FormData) => ({ ...(await publishCatalogSnapshot(prev, fd)), seq: (prev.seq ?? 0) + 1 }),
    initial,
  );
  const resets = `${dry.seq ?? 0}-${pub.seq ?? 0}`;

  useEffect(() => {
    let live = true;
    if (text) sha256Hex(text).then((digest) => live && setHashed({ text, digest }));
    return () => {
      live = false;
    };
  }, [text]);
  const digest = text && hashed.text === text ? hashed.digest : "";

  const local = useMemo(
    () => (text.trim() ? parseSnapshot(text, format, { countryCode: country, ...meta }) : null),
    [text, format, country, meta],
  );
  const authority = COUNTRY_AUTHORITIES[country];
  const digestMatches = digest !== "" && isDigest(expected) && normalizeDigest(expected) === digest;
  const dryRunCurrent = dry.stage === "dry_run" && dry.ok === true && dry.digest === digest && digestMatches;
  const version = local?.snapshot?.source_version ?? meta.sourceVersion;

  async function onFile(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    if (!file) return;
    if (file.size > MAX_SNAPSHOT_BYTES) {
      setFileNote(`${file.name} is larger than this console accepts in one upload.`);
      return;
    }
    setFormat(file.name.toLowerCase().endsWith(".csv") ? "csv" : "json");
    setText(await file.text());
    setFileNote(`Loaded ${file.name}.`);
  }

  return (
    <form className="space-y-6" aria-describedby={`${ids}-intro`}>
      {/* React resets the form after each action; a select or radio would fall back to its first
          option and publish a CSV as JSON. The hidden inputs carry the chosen values instead. */}
      <input type="hidden" name="country" value={country} />
      <input type="hidden" name="format" value={format} />
      <p id={`${ids}-intro`} className="text-sm text-ink-2">
        Install only a snapshot exported from the national authority. The console never adds, guesses or edits a
        product. Prescribing in a country stays closed until a verified snapshot is published.
      </p>

      <fieldset className="grid gap-4 sm:grid-cols-2">
        <legend className="mb-2 text-sm font-semibold text-ink">Source</legend>
        <label className={LABEL}>
          Country and authority
          <select key={`${resets}`} name={`${ids}-country`} value={country} onChange={(e) => setCountry(e.currentTarget.value)} className={INPUT}>
            {Object.entries(COUNTRY_AUTHORITIES).map(([code, name]) => (
              <option key={code} value={code}>
                {COUNTRY_NAMES[code] ?? code} ({code}): {name}
              </option>
            ))}
          </select>
        </label>
        <div role="radiogroup" aria-label="Snapshot format" className="grid gap-1.5 text-sm font-medium text-ink-2">
          Snapshot format
          <div className="flex gap-4 pt-2">
            {(["json", "csv"] as const).map((value) => (
              <label key={value} className="inline-flex items-center gap-2 text-ink">
                <input
                  key={`${value}-${resets}`}
                  type="radio"
                  name={`${ids}-format`}
                  value={value}
                  checked={format === value}
                  onChange={() => setFormat(value)}
                />
                {value.toUpperCase()}
              </label>
            ))}
          </div>
        </div>
        {format === "csv" && (
          <>
            <label className={LABEL}>
              Source URL at {authority}
              <input
                name="sourceUrl"
                type="url"
                required
                value={meta.sourceUrl}
                onChange={(e) => setMeta({ ...meta, sourceUrl: e.currentTarget.value })}
                placeholder="https://"
                className={INPUT}
              />
            </label>
            <label className={LABEL}>
              Source version or release label
              <input
                name="sourceVersion"
                required
                maxLength={150}
                value={meta.sourceVersion}
                onChange={(e) => setMeta({ ...meta, sourceVersion: e.currentTarget.value })}
                className={INPUT}
              />
            </label>
            <label className={LABEL}>
              Valid until (UTC)
              <input
                name="validUntil"
                type="date"
                required
                value={meta.validUntil}
                onChange={(e) => setMeta({ ...meta, validUntil: e.currentTarget.value })}
                className={INPUT}
              />
            </label>
          </>
        )}
      </fieldset>

      <fieldset className="space-y-3">
        <legend className="mb-2 text-sm font-semibold text-ink">Snapshot</legend>
        <label className={LABEL}>
          Upload the exported file (.json or .csv)
          <input type="file" accept=".json,.csv,application/json,text/csv" onChange={onFile} className="block w-full text-sm text-ink-2 file:me-3 file:rounded-[var(--radius-sm)] file:border file:border-line-strong file:bg-raised file:px-3 file:py-1.5 file:text-sm file:text-ink-2" />
        </label>
        {fileNote && (
          <p role="status" className="text-xs text-ink-3">
            {fileNote}
          </p>
        )}
        <label className={LABEL}>
          Or paste its exact contents
          <textarea
            name="snapshot"
            required
            rows={10}
            spellCheck={false}
            value={text}
            onChange={(e) => setText(e.currentTarget.value)}
            className={`${INPUT} font-mono text-xs`}
          />
        </label>
        <label className={LABEL}>
          Expected SHA-256 digest
          <input
            name="expectedSha256"
            required
            autoComplete="off"
            spellCheck={false}
            pattern="[0-9a-fA-F]{64}"
            value={expected}
            onChange={(e) => setExpected(e.currentTarget.value)}
            aria-describedby={`${ids}-digest`}
            className={`${INPUT} font-mono text-xs`}
          />
        </label>
        <div id={`${ids}-digest`} className="text-xs text-ink-3" aria-live="polite">
          <p>Copy the digest the authority published for this file, or the one in your verification record.</p>
          {digest && (
            <p className="mt-1 break-all">
              Digest of this file: <span className="font-mono text-ink-2">{digest}</span>{" "}
              {isDigest(expected) &&
                (digestMatches ? (
                  <span className="inline-flex items-center gap-1 font-semibold text-success">
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" /> matches
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 font-semibold text-danger">
                    <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" /> does not match
                  </span>
                ))}
            </p>
          )}
        </div>
      </fieldset>

      {local && local.errors.length > 0 && (
        <div>
          <Banner tone="warn">
            {local.errors.length} problem{local.errors.length === 1 ? "" : "s"} found before sending. Fix them in the
            source export, not here.
          </Banner>
          <ErrorTable errors={local.errors.slice(0, 200)} total={local.errors.length} caption="Problems found in this browser" />
        </div>
      )}

      <div className="flex flex-wrap gap-3">
        <SubmitButton
          formAction={dryAction}
          disabled={!digestMatches || !local || local.errors.length > 0}
          className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-line-strong bg-surface px-4 py-2 text-sm font-semibold text-ink hover:bg-hover"
        >
          <FlaskConical className="h-4 w-4" aria-hidden="true" />
          <span>Run dry run</span>
        </SubmitButton>
      </div>

      <div aria-live="polite" className="space-y-3">
        {dry.code && <Banner tone="warn">{catalogRefusal(dry.code)}</Banner>}
        {dry.stage === "dry_run" && (
          <section aria-label="Dry run result" className="rounded-[var(--radius-md)] border border-line bg-sunken/40 p-4 text-sm">
            <p className="font-semibold text-ink">
              Dry run: {dry.validRowCount ?? 0} of {dry.rowCount ?? 0} rows valid, {dry.errorCount ?? 0} problem
              {dry.errorCount === 1 ? "" : "s"}.
            </p>
            <dl className="mt-2 grid gap-1 text-xs text-ink-3">
              <div>
                <dt className="inline">File digest: </dt>
                <dd className="inline break-all font-mono text-ink-2">{dry.digest}</dd>
              </div>
              <div>
                <dt className="inline">Ingested content digest: </dt>
                <dd className="inline break-all font-mono text-ink-2">{dry.canonical}</dd>
              </div>
            </dl>
            {dry.errors && dry.errors.length > 0 && (
              <ErrorTable errors={dry.errors} total={dry.errorCount ?? dry.errors.length} caption="Problems found by the server dry run" />
            )}
          </section>
        )}
      </div>

      {dryRunCurrent && (
        <fieldset className="space-y-3 rounded-[var(--radius-md)] border border-warn/40 bg-warn-surface p-4">
          <legend className="px-1 text-sm font-semibold text-ink">Publish</legend>
          <input type="hidden" name="reviewedSha256" value={dry.digest} />
          <p className="text-sm text-ink-2">
            Publishing replaces the live {country} catalog in one step. Prescribers see only these products from then on.
          </p>
          <label className="flex items-start gap-2 text-sm text-ink">
            <input type="checkbox" name="confirm" required className="mt-1" />
            <span>
              I verified this {authority} snapshot{version ? ` (${version})` : ""} against the authority&apos;s source and
              its SHA-256 digest.
            </span>
          </label>
          <SubmitButton
            formAction={pubAction}
            className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] bg-accent px-4 py-2 text-sm font-semibold text-accent-fg hover:bg-accent-hover"
          >
            <UploadCloud className="h-4 w-4" aria-hidden="true" />
            <span>Publish to {country}</span>
          </SubmitButton>
        </fieldset>
      )}
      {dry.stage === "dry_run" && dry.ok && !dryRunCurrent && (
        <p className="text-sm text-ink-2">The snapshot or digest changed after the dry run. Run the dry run again to publish.</p>
      )}

      <div aria-live="polite">
        {pub.code && <Banner tone="warn">{catalogRefusal(pub.code)}</Banner>}
        {pub.stage === "published" && (
          <Banner>
            <span className="inline-flex items-center gap-1.5">
              <FileCheck2 className="h-4 w-4" aria-hidden="true" />
              {pub.replayed
                ? "This snapshot is already the live release. Nothing changed."
                : `Published ${pub.rowCount ?? 0} products. ${pub.withdrawnPriorReleaseId ? "The previous release was withdrawn in the same step." : "No other release was live for the country."}`}
            </span>
          </Banner>
        )}
      </div>
    </form>
  );
}
