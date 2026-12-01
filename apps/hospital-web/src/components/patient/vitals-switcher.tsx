"use client";

import { useState } from "react";
import { Activity, Heart, Scale, Wind } from "lucide-react";
import {
  AreaLineChart,
  type AreaLineSeries,
  type ChartTone,
  type ReferenceBand,
} from "@/components/charts/area-line-chart";

export type VitalPoint = {
  ts: string;
  value: number;
};

export type VitalBucket = {
  unit?: string | null;
  latest?: number | null;
  previous?: number | null;
  delta?: number | null;
  min?: number | null;
  max?: number | null;
  avg?: number | null;
  ref_low?: number | null;
  ref_high?: number | null;
  points?: VitalPoint[];
};

export type PatientVitalsMap = {
  systolic_bp?: VitalBucket;
  diastolic_bp?: VitalBucket;
  heart_rate?: VitalBucket;
  spo2?: VitalBucket;
  temperature?: VitalBucket;
  weight?: VitalBucket;
};

type VitalTabKey = "systolic_bp" | "heart_rate" | "spo2" | "weight";

const VITAL_TABS: readonly {
  key: VitalTabKey;
  label: string;
  defaultUnit: string;
  tone: ChartTone;
  Icon: typeof Activity;
}[] = [
  { key: "systolic_bp", label: "Systolic BP", defaultUnit: "mmHg", tone: "tide", Icon: Activity },
  { key: "heart_rate", label: "Heart Rate", defaultUnit: "bpm", tone: "accent", Icon: Heart },
  { key: "spo2", label: "SpO₂", defaultUnit: "%", tone: "success", Icon: Wind },
  { key: "weight", label: "Weight", defaultUnit: "kg", tone: "warn", Icon: Scale },
];

function shortLabel(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(5, 10);
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

function fmtNum(n: number | null | undefined): string {
  if (typeof n !== "number" || !Number.isFinite(n)) return "—";
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}

export function VitalsSwitcher({
  vitals,
  days,
}: {
  vitals: PatientVitalsMap;
  days: number;
}) {
  const [selected, setSelected] = useState<VitalTabKey>("systolic_bp");

  const activeTab = VITAL_TABS.find((t) => t.key === selected) ?? VITAL_TABS[0];
  const bucket = vitals[selected];
  const unit = bucket?.unit || activeTab.defaultUnit;
  const pts = Array.isArray(bucket?.points) ? bucket!.points! : [];

  const series: AreaLineSeries[] = [];
  if (pts.length > 0) {
    series.push({
      id: selected,
      label: activeTab.label,
      tone: activeTab.tone,
      unit,
      points: pts.map((p) => ({
        label: shortLabel(p.ts),
        value: typeof p.value === "number" && Number.isFinite(p.value) ? p.value : null,
      })),
    });

    if (
      selected === "systolic_bp" &&
      Array.isArray(vitals.diastolic_bp?.points) &&
      vitals.diastolic_bp!.points!.length === pts.length
    ) {
      series.push({
        id: "diastolic_bp",
        label: "Diastolic BP",
        tone: "ink",
        dashed: true,
        fill: false,
        unit,
        points: vitals.diastolic_bp!.points!.map((p) => ({
          label: shortLabel(p.ts),
          value: typeof p.value === "number" && Number.isFinite(p.value) ? p.value : null,
        })),
      });
    }
  }

  const referenceBand: ReferenceBand | undefined =
    typeof bucket?.ref_low === "number" && typeof bucket?.ref_high === "number"
      ? {
          low: bucket.ref_low,
          high: bucket.ref_high,
          label: `Reference ${fmtNum(bucket.ref_low)}–${fmtNum(bucket.ref_high)} ${unit}`,
          tone: "success",
        }
      : undefined;

  const delta = bucket?.delta;

  return (
    <div className="space-y-4">
      <div
        role="tablist"
        aria-label="Vital sign series"
        className="grid grid-cols-2 gap-2 sm:grid-cols-4"
      >
        {VITAL_TABS.map((tab) => {
          const item = vitals[tab.key];
          const isActive = tab.key === selected;
          const Icon = tab.Icon;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setSelected(tab.key)}
              className={`rounded-[var(--radius-sm)] border px-3 py-2.5 text-left transition-all duration-150 ${
                isActive
                  ? "border-accent-ink/45 bg-accent-surface shadow-[var(--lift-sm)]"
                  : "border-line bg-sunken/50 hover:border-line-strong hover:bg-hover"
              }`}
            >
              <div className="flex items-center justify-between gap-1.5">
                <span className="text-xs font-medium text-ink-2">{tab.label}</span>
                <Icon
                  className={`h-3.5 w-3.5 shrink-0 ${
                    isActive ? "text-accent-ink" : "text-ink-4"
                  }`}
                  aria-hidden="true"
                />
              </div>
              <p className="mt-1.5 font-mono text-base font-semibold tabular-nums text-ink">
                {fmtNum(item?.latest)}
                <span
                  className={`ml-1 text-[11px] font-normal ${
                    isActive ? "text-ink-2" : "text-ink-3"
                  }`}
                >
                  {item?.unit || tab.defaultUnit}
                </span>
              </p>
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-sm)] border border-line bg-sunken/40 px-4 py-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
          <span className="text-ink-3">
            Latest:{" "}
            <strong className="font-mono font-semibold tabular-nums text-ink">
              {fmtNum(bucket?.latest)} {unit}
            </strong>
          </span>
          <span className="text-ink-3">
            Average ({days}d):{" "}
            <strong className="font-mono font-semibold tabular-nums text-ink">
              {fmtNum(bucket?.avg)} {unit}
            </strong>
          </span>
          <span className="text-ink-3">
            Range:{" "}
            <strong className="font-mono font-semibold tabular-nums text-ink">
              {fmtNum(bucket?.min)}–{fmtNum(bucket?.max)} {unit}
            </strong>
          </span>
        </div>
        {typeof delta === "number" && Number.isFinite(delta) && (
          <span className="rounded-[var(--radius-sm)] border border-line-strong bg-raised px-2 py-0.5 font-mono text-[11px] font-medium tabular-nums text-ink-2">
            {delta > 0 ? `+${fmtNum(delta)}` : fmtNum(delta)} {unit} vs prior
          </span>
        )}
      </div>

      <AreaLineChart
        ariaLabel={`${activeTab.label} trend over the last ${days} days`}
        series={series}
        referenceBand={referenceBand}
        unit={unit}
        height={230}
        emptyLabel={`No ${activeTab.label.toLowerCase()} readings recorded in the last ${days} days.`}
      />
    </div>
  );
}
