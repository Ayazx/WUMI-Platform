"use client";

import { useCallback, useSyncExternalStore } from "react";
import { AlertTriangle, CheckCircle2, ShieldAlert } from "lucide-react";

export type FlaggedAnalyte = {
  code: string;
  name: string;
  value: string;
  unit: string;
  flag: string;
  reference: string;
};

const CRITICAL_FLAGS = new Set(["LL", "HH", "CRIT", "AA"]);
const ABNORMAL_FLAGS = new Set(["L", "H", "A"]);

const STORAGE_PREFIX = "wumi:lab-critical-ack:";
const memoryFallback = new Map<string, string>();
const listeners = new Set<() => void>();

function subscribeAck(callback: () => void): () => void {
  listeners.add(callback);
  const onStorage = (event: StorageEvent) => {
    if (!event.key || event.key.startsWith(STORAGE_PREFIX)) {
      callback();
    }
  };
  if (typeof window !== "undefined") {
    window.addEventListener("storage", onStorage);
  }
  return () => {
    listeners.delete(callback);
    if (typeof window !== "undefined") {
      window.removeEventListener("storage", onStorage);
    }
  };
}

function readAck(orderId: string): string | null {
  const key = `${STORAGE_PREFIX}${orderId}`;
  try {
    if (typeof window !== "undefined" && window.sessionStorage) {
      return window.sessionStorage.getItem(key) ?? memoryFallback.get(key) ?? null;
    }
  } catch {
    // Fall back to in-memory map if sessionStorage is unavailable.
  }
  return memoryFallback.get(key) ?? null;
}

function writeAck(orderId: string, timeLabel: string): void {
  const key = `${STORAGE_PREFIX}${orderId}`;
  memoryFallback.set(key, timeLabel);
  try {
    if (typeof window !== "undefined" && window.sessionStorage) {
      window.sessionStorage.setItem(key, timeLabel);
    }
  } catch {
    // In-memory fallback already updated.
  }
  for (const listener of listeners) {
    listener();
  }
}

function formatClockHHMM(date: Date): string {
  return new Intl.DateTimeFormat("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
}

function isCriticalFlag(flag: string): boolean {
  return CRITICAL_FLAGS.has(flag.trim().toUpperCase());
}

function isAbnormalFlag(flag: string): boolean {
  return ABNORMAL_FLAGS.has(flag.trim().toUpperCase());
}

export function CriticalAckBanner({
  orderId,
  flaggedAnalytes,
}: {
  orderId: string;
  flaggedAnalytes: FlaggedAnalyte[];
}) {
  const critical = flaggedAnalytes.filter((a) => isCriticalFlag(a.flag));
  const abnormal = flaggedAnalytes.filter((a) => isAbnormalFlag(a.flag));
  const allFlagged = [...critical, ...abnormal];

  const getSnapshot = useCallback(() => readAck(orderId), [orderId]);
  const ackTime = useSyncExternalStore(subscribeAck, getSnapshot, () => null);

  const handleAcknowledge = useCallback(() => {
    writeAck(orderId, formatClockHHMM(new Date()));
  }, [orderId]);

  if (allFlagged.length === 0) {
    return null;
  }

  const hasCritical = critical.length > 0;

  if (ackTime) {
    return (
      <section
        aria-label={
          hasCritical
            ? "Critical result acknowledgment"
            : "Abnormal result acknowledgment"
        }
        className="print:hidden rounded-[var(--radius-md)] border border-success/45 bg-success-surface/35 p-4 shadow-[var(--lift-sm)]"
      >
        <div className="flex flex-wrap items-center gap-2.5 text-success">
          <CheckCircle2
            className="h-4 w-4 shrink-0"
            aria-hidden="true"
          />
          <p className="text-xs font-semibold tracking-[0.02em]">
            Acknowledged by bench clinician ·{" "}
            <span className="font-mono tabular-nums">{ackTime}</span> — ready
            for step-up sign &amp; release
          </p>
        </div>

        <ul className="mt-3 flex flex-wrap gap-2">
          {allFlagged.map((item) => {
            const crit = isCriticalFlag(item.flag);
            const valueText = [item.value, item.unit].filter(Boolean).join(" ");
            return (
              <li
                key={`${item.code}-${item.flag}`}
                className={`inline-flex flex-wrap items-center gap-1.5 rounded-[var(--radius-sm)] border bg-raised px-2.5 py-1 text-xs shadow-[var(--lift-sm)] ${
                  crit ? "border-danger/40" : "border-warn/40"
                }`}
              >
                <span className="font-medium text-ink">{item.name}</span>
                <span aria-hidden="true" className="text-ink-4">
                  ·
                </span>
                <span className="font-mono font-semibold text-ink tabular-nums">
                  {valueText}
                </span>
                <span
                  className={`inline-flex items-center rounded-[var(--radius-sm)] border px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.06em] ${
                    crit
                      ? "border-danger/45 bg-danger-surface text-danger"
                      : "border-warn/45 bg-warn-surface text-warn"
                  }`}
                >
                  {crit
                    ? `Critical · ${item.flag.toUpperCase()}`
                    : `Abnormal · ${item.flag.toUpperCase()}`}
                </span>
                {item.reference && item.reference !== "—" && (
                  <>
                    <span aria-hidden="true" className="text-ink-4">
                      ·
                    </span>
                    <span className="font-mono text-[11px] text-ink-3 tabular-nums">
                      Ref {item.reference}
                    </span>
                  </>
                )}
              </li>
            );
          })}
        </ul>
      </section>
    );
  }

  return (
    <div
      role="alert"
      className={`print:hidden rounded-[var(--radius-md)] border p-4 shadow-[var(--lift-sm)] ${
        hasCritical
          ? "border-danger/50 bg-danger-surface/35"
          : "border-warn/45 bg-warn-surface/25"
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-2.5">
          {hasCritical ? (
            <ShieldAlert
              className="mt-0.5 h-4 w-4 shrink-0 text-danger"
              aria-hidden="true"
            />
          ) : (
            <AlertTriangle
              className="mt-0.5 h-4 w-4 shrink-0 text-warn"
              aria-hidden="true"
            />
          )}
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <p
                className={`text-xs font-semibold uppercase tracking-[0.06em] ${
                  hasCritical ? "text-danger" : "text-warn"
                }`}
              >
                {hasCritical
                  ? `Critical result escalation · ${critical.length} critical${
                      abnormal.length > 0 ? ` · ${abnormal.length} abnormal` : ""
                    }`
                  : `Abnormal result alert · ${abnormal.length} flagged analyte${
                      abnormal.length === 1 ? "" : "s"
                    }`}
              </p>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-ink-2">
              {hasCritical
                ? "Verify specimen integrity and critical-value escalation before step-up sign & release."
                : "Review out-of-range analytes against reference intervals before step-up sign & release."}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleAcknowledge}
          className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-[var(--radius-sm)] border bg-raised px-3.5 py-2 text-xs font-semibold shadow-[var(--lift-sm)] transition-colors hover:bg-hover ${
            hasCritical
              ? "border-danger/50 text-danger"
              : "border-warn/50 text-warn"
          }`}
        >
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>
            {hasCritical
              ? "Acknowledge critical result"
              : "Acknowledge abnormal result"}
          </span>
        </button>
      </div>

      <ul className="mt-3 flex flex-wrap gap-2">
        {allFlagged.map((item) => {
          const crit = isCriticalFlag(item.flag);
          const valueText = [item.value, item.unit].filter(Boolean).join(" ");
          return (
            <li
              key={`${item.code}-${item.flag}`}
              className={`inline-flex flex-wrap items-center gap-1.5 rounded-[var(--radius-sm)] border bg-raised px-2.5 py-1.5 text-xs shadow-[var(--lift-sm)] ${
                crit ? "border-danger/45" : "border-warn/40"
              }`}
            >
              <span className="font-semibold text-ink">{item.name}</span>
              <span aria-hidden="true" className="text-ink-4">
                ·
              </span>
              <span
                className={`font-mono font-semibold tabular-nums ${
                  crit ? "text-danger" : "text-warn"
                }`}
              >
                {valueText}
              </span>
              <span
                className={`inline-flex items-center rounded-[var(--radius-sm)] border px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.06em] ${
                  crit
                    ? "border-danger/45 bg-danger-surface text-danger"
                    : "border-warn/45 bg-warn-surface text-warn"
                }`}
              >
                {crit
                  ? `Critical · ${item.flag.toUpperCase()}`
                  : `Abnormal · ${item.flag.toUpperCase()}`}
              </span>
              {item.reference && item.reference !== "—" && (
                <>
                  <span aria-hidden="true" className="text-ink-4">
                    ·
                  </span>
                  <span className="font-mono text-[11px] text-ink-3 tabular-nums">
                    Ref {item.reference}
                  </span>
                </>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
