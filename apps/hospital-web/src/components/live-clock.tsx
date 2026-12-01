"use client";

import { useEffect, useState } from "react";
import { Clock } from "lucide-react";

function formatFacilityTime(date: Date): string {
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");
  return `${hours}:${minutes}`;
}

export function LiveClock() {
  const [time, setTime] = useState<string | null>(null);

  useEffect(() => {
    const update = () => {
      setTime(formatFacilityTime(new Date()));
    };
    update();
    const intervalId = window.setInterval(update, 30_000);
    return () => window.clearInterval(intervalId);
  }, []);

  return (
    <span
      aria-label={time ? `Facility time ${time}` : "Facility time"}
      className="hidden md:inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-line bg-sunken px-2 py-1 font-mono text-[11px] tabular-nums text-ink-3"
    >
      <Clock className="h-3 w-3 shrink-0 text-ink-4" aria-hidden="true" />
      <span>{time ?? "--:--"}</span>
    </span>
  );
}
