"use client";

import { formatTimestamp } from "@/lib/clinic-time";
import { useMemo, useState } from "react";
import Link from "next/link";
import {
  Activity,
  FlaskConical,
  Pill,
  ShieldCheck,
  Stethoscope,
} from "lucide-react";
import { StatusBadge } from "@/components/ui/status-badge";

export type TimelineCategory = "encounter" | "vital" | "lab" | "rx" | "consent";

export type TimelineEvent = {
  id: string;
  category: TimelineCategory;
  title: string;
  detail: string;
  status: string;
  provisional?: boolean;
  timestamp: string;
  href?: string;
};

type FilterKey = "all" | TimelineCategory;

const FILTERS: readonly { key: FilterKey; label: string }[] = [
  { key: "all", label: "All" },
  { key: "encounter", label: "Visits" },
  { key: "vital", label: "Vitals" },
  { key: "lab", label: "Lab results" },
  { key: "rx", label: "Medicines" },
  { key: "consent", label: "Record sharing" },
];

const CATEGORY_META: Record<
  TimelineCategory,
  {
    label: string;
    nodeClass: string;
    Icon: typeof Stethoscope;
  }
> = {
  encounter: {
    label: "Visit",
    nodeClass: "border-accent-ink/35 bg-accent-surface text-accent-ink",
    Icon: Stethoscope,
  },
  vital: {
    label: "Vital",
    nodeClass: "border-tide/35 bg-sunken text-tide",
    Icon: Activity,
  },
  lab: {
    label: "Lab",
    nodeClass: "border-warn/35 bg-warn-surface text-warn",
    Icon: FlaskConical,
  },
  rx: {
    label: "Medicines",
    nodeClass: "border-success/35 bg-success-surface text-success",
    Icon: Pill,
  },
  consent: {
    label: "Record sharing",
    nodeClass: "border-line-strong bg-band text-ink-2",
    Icon: ShieldCheck,
  },
};

function formatTimelineTimestamp(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "Time unavailable";
  if (/T.*(?:Z|[+-]\d{2}:?\d{2})$/i.test(trimmed)) {
    const date = new Date(trimmed);
    if (Number.isFinite(date.getTime()))
      return formatTimestamp(trimmed);
  }
  const normalized = trimmed.replace("T", " ");
  if (/^\d{4}-\d{2}-\d{2}/.test(normalized)) {
    return normalized.length >= 16 ? normalized.slice(0, 16) : normalized;
  }
  return trimmed;
}

export function PatientTimeline({ events }: { events: TimelineEvent[] }) {
  const [activeFilter, setActiveFilter] = useState<FilterKey>("all");

  const counts = useMemo(() => {
    const map: Record<FilterKey, number> = {
      all: events.length,
      encounter: 0,
      vital: 0,
      lab: 0,
      rx: 0,
      consent: 0,
    };
    for (const event of events) {
      map[event.category] += 1;
    }
    return map;
  }, [events]);

  const filtered = useMemo(() => {
    if (activeFilter === "all") return events;
    return events.filter((event) => event.category === activeFilter);
  }, [events, activeFilter]);

  return (
    <div className="space-y-5">
      {/* Filter pill bar */}
      <div
        role="group"
        aria-label="Filter timeline by category"
        className="flex flex-wrap items-center gap-2 print:hidden"
      >
        {FILTERS.map((filter) => {
          const isActive = activeFilter === filter.key;
          const count = counts[filter.key];
          return (
            <button
              key={filter.key}
              type="button"
              aria-pressed={isActive}
              onClick={() => setActiveFilter(filter.key)}
              className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors duration-150 ${
                isActive
                  ? "border-transparent bg-accent text-accent-fg shadow-[var(--lift-sm)]"
                  : "border-line bg-raised text-ink-2 hover:border-line-strong hover:bg-hover hover:text-ink"
              }`}
            >
              <span>{filter.label}</span>
              <span
                aria-hidden="true"
                className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums leading-none ${
                  isActive
                    ? "border border-accent-fg/35 text-accent-fg"
                    : "bg-sunken text-ink-3"
                }`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Empty filter state */}
      {filtered.length === 0 ? (
        <div className="flex flex-col items-start justify-between gap-3 rounded-[var(--radius-md)] border border-dashed border-line-strong bg-sunken/60 px-5 py-6 sm:flex-row sm:items-center">
          <div>
            <p className="text-sm font-medium text-ink">
              No{" "}
              {activeFilter === "all"
                ? "timeline entries"
                : `${FILTERS.find((f) => f.key === activeFilter)?.label.toLowerCase()} entries`}{" "}
              recorded
            </p>
            <p className="mt-1 text-xs text-ink-3">
              {activeFilter === "all"
                ? "Clinical encounters, vitals, lab results, prescriptions, and consent updates will appear here in chronological order."
                : "There are no visible items in this category under your current access scope."}
            </p>
          </div>
          {activeFilter !== "all" && events.length > 0 && (
            <button
              type="button"
              onClick={() => setActiveFilter("all")}
              className="shrink-0 rounded-[var(--radius-sm)] border border-line-strong bg-raised px-3 py-1.5 text-xs font-medium text-ink transition-colors duration-150 hover:bg-hover"
            >
              Show all events
            </button>
          )}
        </div>
      ) : (
        /* Reverse-chronological timeline rail */
        <ol className="relative space-y-4 before:pointer-events-none before:absolute before:top-4 before:bottom-4 before:left-[15px] before:w-px before:bg-line">
          {filtered.map((event) => {
            const meta = CATEGORY_META[event.category];
            const Icon = meta.Icon;
            return (
              <li key={event.id} className="relative pl-10">
                <span
                  aria-hidden="true"
                  className={`absolute top-1 left-0 flex h-8 w-8 items-center justify-center rounded-full border shadow-[var(--lift-sm)] ${meta.nodeClass}`}
                >
                  <Icon className="h-3.5 w-3.5" />
                </span>

                <div className="rounded-[var(--radius-md)] border border-line bg-sunken/45 px-4 py-3 transition-colors duration-150 hover:border-line-strong hover:bg-hover/40">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.1em] text-ink-3">
                          {meta.label}
                        </span>
                        {event.provisional && <StatusBadge status="provisional" />}
                        {event.status && <StatusBadge status={event.status} />}
                      </div>
                      <p className="mt-1 text-sm font-medium text-ink">
                        {event.href ? (
                          <Link
                            href={event.href}
                            className="text-accent-ink underline-offset-4 hover:underline"
                          >
                            {event.title}
                          </Link>
                        ) : (
                          event.title
                        )}
                      </p>
                    </div>
                    <time
                      dateTime={event.timestamp || undefined}
                      className="shrink-0 font-mono text-[11px] tabular-nums text-ink-3"
                    >
                      {formatTimelineTimestamp(event.timestamp)}
                    </time>
                  </div>

                  {event.detail && (
                    <p className="mt-1.5 text-xs leading-relaxed text-ink-2">
                      {event.detail}
                    </p>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
