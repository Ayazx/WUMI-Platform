"use client";

import { useActionState, useId, useRef, useState, type ReactNode } from "react";
import { SectionCard } from "@/components/ui/section-card";
import { SubmitButton } from "@/components/ui/submit-button";
import { dentalStageButton } from "@/lib/dental-stage";
import { recordDentalChartEntry } from "./chart-actions";
import {
  CORRECTION_REASONS, FINDINGS, MAX_DEPTH_MM, PERIODONTAL_SITES, PERIODONTAL_SITE_LABELS, SURFACES,
  type ChartActionState, type DentalChartData, type FindingVersion, type PeriodontalVersion,
} from "./chart-contract";
import styles from "./odontogram.module.css";

type Mode = "Mixed" | "Permanent" | "Primary";
const modes: Mode[] = ["Mixed", "Permanent", "Primary"];
const rows = [
  { label: "Upper permanent", mode: "Permanent", teeth: ["18", "17", "16", "15", "14", "13", "12", "11", "21", "22", "23", "24", "25", "26", "27", "28"] },
  { label: "Upper primary", mode: "Primary", teeth: ["55", "54", "53", "52", "51", "61", "62", "63", "64", "65"] },
  { label: "Lower primary", mode: "Primary", teeth: ["85", "84", "83", "82", "81", "71", "72", "73", "74", "75"] },
  { label: "Lower permanent", mode: "Permanent", teeth: ["48", "47", "46", "45", "44", "43", "42", "41", "31", "32", "33", "34", "35", "36", "37", "38"] },
] as const;

const textInput = "w-full rounded-[var(--radius-sm)] border border-line-strong bg-surface px-2.5 py-2 text-sm text-ink";
const labelClass = "grid gap-1.5 text-sm font-medium text-ink";
const selectedControl = "border-accent-ink bg-accent text-accent-fg";
const idleControl = "border-line-strong bg-surface text-ink hover:bg-hover";
const idle: ChartActionState = { kind: "idle", message: "" };

function versionState(entry: FindingVersion | PeriodontalVersion, superseded: boolean) {
  if (entry.reason_code === "entered_in_error") return "Voided";
  if (entry.current) return "Current";
  return superseded ? "Superseded" : "Previous measurement";
}

function EventHistory({ children, count }: { children: ReactNode; count: number }) {
  if (!count) return null;
  return (
    <details className="rounded-[var(--radius-sm)] border border-line bg-raised px-3 py-2.5">
      <summary className="cursor-pointer text-sm font-semibold text-ink">Entry history ({count})</summary>
      <ol className="mt-2 divide-y divide-line">{children}</ol>
    </details>
  );
}

function HistoryEntry({ entry, children, timeZone, superseded }: {
  entry: FindingVersion | PeriodontalVersion;
  children: ReactNode;
  timeZone: string;
  superseded: boolean;
}) {
  const timestamp = new Intl.DateTimeFormat("en-GB", {
    timeZone, dateStyle: "medium", timeStyle: "short",
  }).format(new Date(entry.recorded_at));
  return (
    <li className="grid gap-0.5 py-2 text-sm">
      <span className="font-medium text-ink">{children} · {versionState(entry, superseded)}</span>
      <span className="text-ink-3">{entry.recorded_by_name || `Staff ID ${entry.recorded_by}`} · <time dateTime={entry.recorded_at}>{timestamp}</time></span>
      {entry.reason_code && <span className="text-ink-3">{CORRECTION_REASONS[entry.reason_code]}</span>}
    </li>
  );
}

function ChartEntryForm({
  encounterId, tooth, kind, target, currentFindings = [], onCancel, onSave,
}: {
  encounterId: string;
  tooth: string;
  kind: "finding" | "periodontal";
  target?: FindingVersion | PeriodontalVersion;
  currentFindings?: FindingVersion[];
  onCancel: () => void;
  onSave: (message: string) => void;
}) {
  const findingTarget = target && "finding" in target && typeof target.finding === "string" ? target : null;
  const depthTarget = target && "depths" in target && Array.isArray(target.depths) ? target : null;
  const [surface, setSurface] = useState<string>(findingTarget?.surface ?? "");
  const [finding, setFinding] = useState<string>(findingTarget?.finding ?? "");
  const [depths, setDepths] = useState(() => PERIODONTAL_SITES.map((_, i) => depthTarget ? String(depthTarget.depths[i]) : ""));
  const [reason, setReason] = useState("");
  const [toothCorrection, setToothCorrection] = useState(tooth);
  const request = useRef<{ fingerprint: string; id: string } | null>(null);
  const voidEntry = reason === "entered_in_error";
  const siteCorrection = reason === "site_error";
  const chosenTooth = siteCorrection ? toothCorrection : tooth;
  const disabledSurfaces = new Set<string>(currentFindings
    .filter(entry => entry.tooth === chosenTooth && entry.id !== findingTarget?.id)
    .map(entry => entry.surface));
  const chosenSurface = findingTarget && !siteCorrection ? findingTarget.surface : surface;
  const validSurface = disabledSurfaces.has(chosenSurface) ? "" : chosenSurface;

  const [state, submit, pending] = useActionState(async (previous: ChartActionState, form: FormData) => {
    if (findingTarget && !siteCorrection) form.set("surface", findingTarget.surface);
    if (voidEntry && findingTarget) form.set("finding", findingTarget.finding);
    if (voidEntry && depthTarget) {
      PERIODONTAL_SITES.forEach((site, index) => form.set(site, String(depthTarget.depths[index])));
    }
    const fingerprint = JSON.stringify([...form.entries()]);
    if (!request.current || request.current.fingerprint !== fingerprint) {
      request.current = { fingerprint, id: crypto.randomUUID() };
    }
    form.set("request", request.current.id);
    const result = await recordDentalChartEntry(encounterId, kind, previous, form);
    if (result.kind === "saved") {
      request.current = null;
      setSurface("");
      setFinding("");
      setDepths(PERIODONTAL_SITES.map(() => ""));
      setReason("");
      onSave(`Tooth ${chosenTooth} · ${result.message}`);
    }
    return result;
  }, idle);

  return (
    <form action={submit} className="grid gap-3 rounded-[var(--radius-sm)] border border-line bg-raised p-3">
      {target && siteCorrection ? (
        <label className={labelClass}>Correct tooth number (FDI)
          <select name="tooth" value={toothCorrection} required disabled={pending} className={textInput}
            onChange={event => { setToothCorrection(event.target.value); setSurface(""); }}>
            {rows.map(row => (
              <optgroup key={row.label} label={row.label}>
                {row.teeth.map(number => <option key={number} value={number}>{number}</option>)}
              </optgroup>
            ))}
          </select>
        </label>
      ) : <input type="hidden" name="tooth" value={tooth} />}
      <input type="hidden" name="supersedes" value={target?.id ?? ""} />
      {target && (
        <label className={labelClass}>Correction reason
          <select name="reason" value={reason} required disabled={pending} onChange={event => setReason(event.target.value)} className={textInput}>
            <option value="">Choose a reason</option>
            {Object.entries(CORRECTION_REASONS).map(([code, name]) => <option key={code} value={code}>{name}</option>)}
          </select>
        </label>
      )}

      {kind === "finding" ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <label className={labelClass}>Surface
            <select name="surface" value={validSurface} required disabled={pending || Boolean(findingTarget && !siteCorrection)} onChange={event => setSurface(event.target.value)} className={textInput}>
              <option value="">Choose a surface</option>
              {Object.entries(SURFACES)
                .filter(([code]) => !disabledSurfaces.has(code))
                .map(([code, name]) => <option key={code} value={code}>{name}</option>)}
            </select>
          </label>
          <label className={labelClass}>Finding
            <select name="finding" value={voidEntry ? findingTarget?.finding : finding} required disabled={pending || voidEntry} onChange={event => setFinding(event.target.value)} className={textInput}>
              <option value="">Choose a finding</option>
              {Object.entries(FINDINGS).map(([code, name]) => <option key={code} value={code}>{name}</option>)}
            </select>
          </label>
        </div>
      ) : (
        <fieldset>
          <legend className="mb-2 text-sm font-semibold text-ink">Pocket depth in mm</legend>
          <div className="grid grid-cols-3 gap-2">
            {PERIODONTAL_SITES.map((site, index) => (
              <label key={site} className={labelClass}>
                <span>{site}<span className="sr-only"> · {PERIODONTAL_SITE_LABELS[index]}</span></span>
                <input name={site} type="number" min={0} max={MAX_DEPTH_MM} step={1} inputMode="numeric" required
                  className={textInput} value={voidEntry ? depthTarget?.depths[index] : depths[index]} disabled={pending || voidEntry}
                  onChange={event => setDepths(values => values.map((value, i) => i === index ? event.target.value : value))} />
              </label>
            ))}
          </div>
        </fieldset>
      )}
      {state.kind === "failed" && <p role="alert" className="text-sm text-warn">{state.message}</p>}
      <div className="flex flex-wrap gap-2">
        <SubmitButton className={dentalStageButton}>
          {voidEntry ? "Void entry" : target ? "Save correction" : kind === "finding" ? "Record finding" : "Record measurement"}
        </SubmitButton>
        {target && <button type="button" disabled={pending} onClick={onCancel} className={dentalStageButton}>Cancel correction</button>}
      </div>
    </form>
  );
}

export function Odontogram({ chart, encounterId, canDocument, timeZone }: {
  chart: DentalChartData;
  encounterId: string;
  canDocument: boolean;
  timeZone: string;
}) {
  const radioName = useId();
  const [mode, setMode] = useState<Mode>("Mixed");
  const [tooth, setTooth] = useState("11");
  const [edit, setEdit] = useState<{ kind: "finding" | "periodontal"; id: string } | null>(null);
  const [message, setMessage] = useState("");
  const [recordNewDepth, setRecordNewDepth] = useState(false);
  const shownRows = rows.filter(row => mode === "Mixed" || row.mode === mode);
  const selected = shownRows.some(row => row.teeth.some(number => number === tooth)) ? tooth : mode === "Primary" ? "51" : "11";
  const allFindings = chart.findings.filter(entry => entry.tooth === selected);
  const allDepths = chart.periodontal.filter(entry => entry.tooth === selected);
  const findings = allFindings.filter(entry => entry.current && entry.reason_code !== "entered_in_error");
  const measurement = allDepths.find(entry => entry.current && entry.reason_code !== "entered_in_error");
  const currentFindings = chart.findings.filter(entry => entry.current && entry.reason_code !== "entered_in_error");
  const displayedFindings = new Set(currentFindings.map(entry => entry.tooth));
  const superseded = new Set([...chart.findings, ...chart.periodontal].map(entry => entry.supersedes_id));
  const displayedDepths = new Set(chart.periodontal.filter(entry => entry.current && entry.reason_code !== "entered_in_error").map(entry => entry.tooth));
  const occupiedSurfaces = new Set(findings.map(entry => entry.surface));
  const findingTarget = edit?.kind === "finding" ? findings.find(entry => entry.id === edit.id) : null;
  const depthTarget = edit?.kind === "periodontal" && measurement?.id === edit.id ? measurement : null;

  function clearEdit() {
    setEdit(null);
    setRecordNewDepth(false);
    setMessage("");
  }

  function showSaved(text: string) {
    setEdit(null);
    setRecordNewDepth(false);
    setMessage(text);
  }

  return (
    <SectionCard title="Odontogram" titleId="dental-odontogram">
      <div className="space-y-4">
        <div role="group" aria-label="Dentition display" className="flex flex-wrap gap-2">
          {modes.map(view => (
            <button key={view} type="button" aria-pressed={mode === view}
              className={`rounded-[var(--radius-sm)] border px-3 py-2 text-sm font-semibold ${mode === view ? selectedControl : idleControl}`}
              onClick={() => { clearEdit(); setMode(view); }}>
              {view}
            </button>
          ))}
        </div>

        <fieldset className="min-w-0">
          <legend className="sr-only">Select a tooth by FDI number</legend>
          <div className={styles.chartScroll}>
            <div className={styles.chart}>
              <div className="flex justify-between text-sm text-ink-3">
                <span>Patient’s right</span><span>Patient’s left</span>
              </div>
              {shownRows.map(row => (
                <div key={row.label} role="group" aria-label={row.label}>
                  <p className="mb-1 text-xs font-medium text-ink-3">{row.label}</p>
                  <div className={`${styles.row} ${row.mode === "Primary" ? styles.rowPrimary : ""}`}>
                    {row.teeth.map((number, index) => (
                      <label key={number} className={index === row.teeth.length / 2 ? styles.midline : undefined}>
                        <input type="radio" name={radioName} value={number} checked={selected === number}
                          aria-label={`Tooth ${number}`} className="peer sr-only"
                          onChange={() => { clearEdit(); setTooth(number); }} />
                        <span aria-hidden="true" className={`flex min-h-10 cursor-pointer flex-col items-center justify-center rounded-[var(--radius-sm)] border font-mono text-sm font-semibold peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent-ink ${selected === number ? selectedControl : idleControl}`}>
                          {number}
                          {(displayedFindings.has(number) || displayedDepths.has(number)) && (
                            <span className="h-1 w-1 rounded-full bg-current" />
                          )}
                        </span>
                      </label>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
          <p className="px-1 text-xs text-ink-3">A dot indicates a current finding or measurement.</p>
        </fieldset>

        <div className="border-t border-line pt-4">
          <h2 className="text-base font-semibold text-ink">Tooth {selected}</h2>
          {message && <p role="status" className="mt-2 text-sm font-medium text-success">{message}</p>}
        </div>

        <div className="grid gap-5 lg:grid-cols-2">
          <section aria-labelledby="tooth-findings" className="min-w-0 space-y-3">
            <h3 id="tooth-findings" className="font-semibold text-ink">Chart findings</h3>
            {!findings.length ? <p className="text-sm text-ink-3">No current findings for this tooth.</p> : (
              <ul className="divide-y divide-line rounded-[var(--radius-sm)] border border-line">
                {findings.map(entry => (
                  <li key={entry.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                    <p className="text-sm"><span className="font-medium text-ink">{SURFACES[entry.surface]}</span> · {FINDINGS[entry.finding]}</p>
                    {canDocument && <button type="button" className={dentalStageButton} aria-label={`Correct ${SURFACES[entry.surface]} finding`}
                      onClick={() => { setMessage(""); setEdit({ kind: "finding", id: entry.id }); }}>Correct</button>}
                  </li>
                ))}
              </ul>
            )}
            {canDocument && (findingTarget || occupiedSurfaces.size < Object.keys(SURFACES).length) && (
              <ChartEntryForm key={`${selected}:${findingTarget?.id ?? "new"}`} encounterId={encounterId} tooth={selected}
                kind="finding" target={findingTarget ?? undefined} currentFindings={currentFindings} onCancel={clearEdit} onSave={showSaved} />
            )}
            <EventHistory count={allFindings.length}>
              {allFindings.map(entry => <HistoryEntry key={entry.id} entry={entry} timeZone={timeZone} superseded={superseded.has(entry.id)}>
                {SURFACES[entry.surface]} · {FINDINGS[entry.finding]}
              </HistoryEntry>)}
            </EventHistory>
          </section>

          <section aria-labelledby="tooth-periodontal" className="min-w-0 space-y-3">
            <h3 id="tooth-periodontal" className="font-semibold text-ink">Periodontal measurements</h3>
            {measurement ? (
              <>
                <dl className="grid grid-cols-3 gap-2">
                  {PERIODONTAL_SITES.map((site, index) => (
                    <div key={site} className="rounded-[var(--radius-sm)] border border-line bg-surface px-2 py-1.5">
                      <dt className="font-mono text-xs text-ink-3">{site}</dt>
                      <dd className="font-semibold text-ink">{measurement.depths[index]} <span className="text-xs font-normal text-ink-3">mm</span></dd>
                    </div>
                  ))}
                </dl>
                {canDocument && <div className="flex flex-wrap gap-2">
                  <button type="button" className={dentalStageButton}
                    onClick={() => { clearEdit(); setEdit({ kind: "periodontal", id: measurement.id }); }}>Correct measurement</button>
                  <button type="button" className={dentalStageButton} aria-pressed={recordNewDepth}
                    onClick={() => { clearEdit(); setRecordNewDepth(!recordNewDepth); }}>Record another measurement</button>
                </div>}
              </>
            ) : <p className="text-sm text-ink-3">No current measurements for this tooth.</p>}
            {canDocument && (!measurement || depthTarget || recordNewDepth) && (
              <ChartEntryForm key={`${selected}:${depthTarget?.id ?? "new"}`} encounterId={encounterId} tooth={selected}
                kind="periodontal" target={depthTarget ?? undefined} onCancel={clearEdit} onSave={showSaved} />
            )}
            <EventHistory count={allDepths.length}>
              {allDepths.map(entry => <HistoryEntry key={entry.id} entry={entry} timeZone={timeZone} superseded={superseded.has(entry.id)}>
                {PERIODONTAL_SITES.map((site, index) => `${site} ${entry.depths[index]}`).join(" · ")} mm
              </HistoryEntry>)}
            </EventHistory>
          </section>
        </div>
      </div>
    </SectionCard>
  );
}
