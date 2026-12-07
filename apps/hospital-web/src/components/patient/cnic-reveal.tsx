"use client";

import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";

export function CnicReveal({
  masked,
  full,
}: {
  masked: string;
  full: string | null;
}) {
  const [revealed, setRevealed] = useState(false);

  if (!full) {
    return (
      <span className="font-mono text-sm tabular-nums text-ink-3">
        Not linked
      </span>
    );
  }

  return (
    // Wraps instead of overflowing, so the Hide button is never pushed out of the card.
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
      <span className="min-w-0 break-all font-mono text-sm font-medium tabular-nums text-ink">
        <span className="print:hidden">{revealed ? full : masked}</span>
        <span className="hidden print:inline">{masked}</span>
      </span>
      <button
        type="button"
        onClick={() => setRevealed((prev) => !prev)}
        aria-pressed={revealed}
        aria-label={revealed ? "Hide CNIC number" : "Show full CNIC number"}
        className="print:hidden inline-flex min-h-7 shrink-0 items-center gap-1.5 rounded-[var(--radius-sm)] border border-line bg-surface px-2.5 py-1 text-xs font-medium text-ink-2 transition-colors hover:bg-hover hover:text-ink"
      >
        {revealed ? (
          <>
            <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Hide</span>
          </>
        ) : (
          <>
            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Show</span>
          </>
        )}
      </button>
    </div>
  );
}
