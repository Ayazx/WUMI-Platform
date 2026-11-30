import { Activity, HeartPulse, Thermometer, Wind } from "lucide-react";
import type { ReactNode } from "react";

export type RawObservation = Record<string, unknown>;

type VitalPoint = {
  value: number;
  unit: string | null;
  timestamp: string | null;
  tsMs: number;
};

const LOINC_SYSTOLIC = new Set(["8480-6"]);
const LOINC_DIASTOLIC = new Set(["8462-4"]);
const LOINC_HEART_RATE = new Set(["8867-4"]);
const LOINC_SPO2 = new Set(["59408-5", "2708-6"]);
const LOINC_TEMP = new Set(["8310-5"]);

function readString(row: RawObservation, keys: string[]): string | null {
  for (const key of keys) {
    const val = row[key];
    if (typeof val === "string" && val.trim()) return val.trim();
  }
  return null;
}

function readNumericValue(row: RawObservation): number | null {
  for (const key of ["value_quantity", "value", "value_string"]) {
    const raw = row[key];
    if (typeof raw === "number" && Number.isFinite(raw)) return raw;
    if (typeof raw === "string" && raw.trim()) {
      const parsed = Number(raw.trim());
      if (Number.isFinite(parsed)) return parsed;
    }
  }
  return null;
}

function formatTimestamp(iso: string | null): string {
  if (!iso) return "No timestamp";
  const clean = iso.replace("T", " ");
  return clean.length >= 16 ? clean.slice(0, 16) : clean;
}

function toPoint(row: RawObservation, index: number): VitalPoint | null {
  if (row.status === "entered-in-error") return null;
  const value = readNumericValue(row);
  if (value == null) return null;
  const timestamp = readString(row, [
    "effective_time",
    "effective_datetime",
    "recorded_at",
    "occurred_at",
    "created_at",
  ]);
  const parsedMs = timestamp ? Date.parse(timestamp) : Number.NaN;
  const tsMs = Number.isFinite(parsedMs) ? parsedMs : index;
  const unit = readString(row, ["value_unit", "unit"]);
  return { value, unit, timestamp, tsMs };
}

function sortChronological(points: VitalPoint[]): VitalPoint[] {
  return [...points].sort((a, b) => a.tsMs - b.tsMs);
}

function buildPolyline(values: number[], width: number, height: number, pad = 4): string {
  if (values.length < 2) return "";
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const innerW = width - pad * 2;
  const innerH = height - pad * 2;
  return values
    .map((v, i) => {
      const x = pad + (i / (values.length - 1)) * innerW;
      const y = pad + (1 - (v - min) / span) * innerH;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
}

function lastCoord(values: number[], width: number, height: number, pad = 4): { x: number; y: number } {
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const innerW = width - pad * 2;
  const innerH = height - pad * 2;
  const v = values[values.length - 1];
  return {
    x: pad + innerW,
    y: pad + (1 - (v - min) / span) * innerH,
  };
}

function Sparkline({
  primary,
  secondary,
}: {
  primary: number[];
  secondary?: number[];
}) {
  const width = 120;
  const height = 32;

  if (primary.length < 2) {
    return (
      <div className="flex h-8 items-center">
        <span className="font-mono text-[11px] text-ink-3">
          {primary.length === 1 ? "1 reading" : "No readings yet"}
        </span>
      </div>
    );
  }

  const allValues = secondary && secondary.length >= 2 ? [...primary, ...secondary] : primary;
  const min = Math.min(...allValues);
  const max = Math.max(...allValues);
  const span = max - min || 1;
  const pad = 4;
  const innerW = width - pad * 2;
  const innerH = height - pad * 2;

  const mapSeries = (series: number[]) =>
    series
      .map((v, i) => {
        const x = pad + (i / (series.length - 1)) * innerW;
        const y = pad + (1 - (v - min) / span) * innerH;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(" ");

  const primaryPoints = secondary && secondary.length >= 2
    ? mapSeries(primary)
    : buildPolyline(primary, width, height, pad);
  const secondaryPoints =
    secondary && secondary.length >= 2 ? mapSeries(secondary) : null;
  const end =
    secondary && secondary.length >= 2
      ? {
          x: pad + innerW,
          y: pad + (1 - (primary[primary.length - 1] - min) / span) * innerH,
        }
      : lastCoord(primary, width, height, pad);

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="h-8 w-full overflow-visible"
      aria-hidden="true"
    >
      {secondaryPoints && (
        <polyline
          fill="none"
          stroke="var(--accent)"
          strokeWidth="1.5"
          strokeOpacity="0.65"
          strokeDasharray="3 2"
          strokeLinecap="round"
          strokeLinejoin="round"
          points={secondaryPoints}
        />
      )}
      <polyline
        fill="none"
        stroke="var(--tide)"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={primaryPoints}
      />
      <circle cx={end.x} cy={end.y} r="2.75" fill="var(--tide)" />
    </svg>
  );
}

function VitalCard({
  label,
  icon,
  value,
  unit,
  timestamp,
  readingCount,
  primarySeries,
  secondarySeries,
}: {
  label: string;
  icon: ReactNode;
  value: string;
  unit?: string | null;
  timestamp: string | null;
  readingCount: number;
  primarySeries: number[];
  secondarySeries?: number[];
}) {
  return (
    <div className="flex flex-col justify-between gap-2 rounded-[var(--radius-md)] border border-line bg-raised p-4 shadow-[var(--lift-sm)]">
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-3">
          {label}
        </span>
        <span className="text-tide" aria-hidden="true">
          {icon}
        </span>
      </div>

      <div className="flex items-baseline gap-1.5">
        <span className="text-xl font-semibold tracking-tight tabular-nums text-ink">
          {value}
        </span>
        {unit && (
          <span className="font-mono text-xs text-ink-3">{unit}</span>
        )}
      </div>

      <Sparkline primary={primarySeries} secondary={secondarySeries} />

      <div className="flex items-center justify-between gap-2 border-t border-line pt-2 font-mono text-[11px] tabular-nums text-ink-3">
        <span className="truncate">{timestamp ? formatTimestamp(timestamp) : "—"}</span>
        {readingCount > 1 && <span className="shrink-0">{readingCount} pts</span>}
      </div>
    </div>
  );
}

/**
 * Pure-SVG 4-card vitals telemetry strip (BP, HR, SpO2, Temperature).
 * Reads LOINC-coded observations from the clinician summary / chart payload.
 */
export function VitalsTrendStrip({
  observations,
}: {
  observations?: RawObservation[];
}) {
  const systolic: VitalPoint[] = [];
  const diastolic: VitalPoint[] = [];
  const heartRate: VitalPoint[] = [];
  const spo2: VitalPoint[] = [];
  const temp: VitalPoint[] = [];

  (observations ?? []).forEach((row, index) => {
    const point = toPoint(row, index);
    if (!point) return;

    const code = readString(row, ["code_code", "code"]) ?? "";
    const display = (readString(row, ["code_display", "display", "title"]) ?? "").toLowerCase();

    if (LOINC_SYSTOLIC.has(code) || display.includes("systolic")) {
      systolic.push(point);
    } else if (LOINC_DIASTOLIC.has(code) || display.includes("diastolic")) {
      diastolic.push(point);
    } else if (
      LOINC_SPO2.has(code) ||
      display.includes("spo2") ||
      display.includes("oxygen saturation") ||
      display.includes("oximetry")
    ) {
      spo2.push(point);
    } else if (
      LOINC_HEART_RATE.has(code) ||
      display.includes("heart rate") ||
      display.includes("pulse")
    ) {
      heartRate.push(point);
    } else if (LOINC_TEMP.has(code) || display.includes("temperature") || display.includes("temp")) {
      temp.push(point);
    }
  });

  const sysSorted = sortChronological(systolic);
  const diaSorted = sortChronological(diastolic);
  const hrSorted = sortChronological(heartRate);
  const spo2Sorted = sortChronological(spo2);
  const tempSorted = sortChronological(temp);

  const latestSys = sysSorted[sysSorted.length - 1] ?? null;
  const latestDia = diaSorted[diaSorted.length - 1] ?? null;
  const latestHr = hrSorted[hrSorted.length - 1] ?? null;
  const latestSpo2 = spo2Sorted[spo2Sorted.length - 1] ?? null;
  const latestTemp = tempSorted[tempSorted.length - 1] ?? null;

  const bpDisplay = latestSys
    ? latestDia
      ? `${Math.round(latestSys.value)}/${Math.round(latestDia.value)}`
      : `${Math.round(latestSys.value)}`
    : "—";

  return (
    <section aria-labelledby="vitals-telemetry-heading" className="mt-6">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2
          id="vitals-telemetry-heading"
          className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-3"
        >
          Vitals telemetry
        </h2>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <VitalCard
          label="Blood pressure"
          icon={<Activity className="h-4 w-4" />}
          value={bpDisplay}
          unit={latestSys ? latestSys.unit ?? "mmHg" : null}
          timestamp={latestSys?.timestamp ?? latestDia?.timestamp ?? null}
          readingCount={sysSorted.length}
          primarySeries={sysSorted.map((p) => p.value)}
          secondarySeries={diaSorted.map((p) => p.value)}
        />
        <VitalCard
          label="Heart rate"
          icon={<HeartPulse className="h-4 w-4" />}
          value={latestHr ? `${Math.round(latestHr.value)}` : "—"}
          unit={latestHr ? latestHr.unit ?? "bpm" : null}
          timestamp={latestHr?.timestamp ?? null}
          readingCount={hrSorted.length}
          primarySeries={hrSorted.map((p) => p.value)}
        />
        <VitalCard
          label="SpO₂"
          icon={<Wind className="h-4 w-4" />}
          value={latestSpo2 ? `${Math.round(latestSpo2.value)}` : "—"}
          unit={latestSpo2 ? latestSpo2.unit ?? "%" : null}
          timestamp={latestSpo2?.timestamp ?? null}
          readingCount={spo2Sorted.length}
          primarySeries={spo2Sorted.map((p) => p.value)}
        />
        <VitalCard
          label="Temperature"
          icon={<Thermometer className="h-4 w-4" />}
          value={latestTemp ? latestTemp.value.toFixed(1) : "—"}
          unit={latestTemp ? latestTemp.unit ?? "°C" : null}
          timestamp={latestTemp?.timestamp ?? null}
          readingCount={tempSorted.length}
          primarySeries={tempSorted.map((p) => p.value)}
        />
      </div>
    </section>
  );
}
