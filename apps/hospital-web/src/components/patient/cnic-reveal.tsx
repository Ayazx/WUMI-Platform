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
    <div className="inline-flex items-center gap-2">
      <span className="font-mono text-sm font-medium tabular-nums text-ink">
        <span className="print:hidden">{revealed ? full : masked}</span>
        <span className="hidden print:inline">{masked}</span>
      </span>
      <button
        type="button"
        onClick={() => setRevealed((prev) => !prev)}
        aria-pressed={revealed}
        aria-label={revealed ? "Mask CNIC number" : "Reveal full CNIC number"}
        className="print:hidden inline-flex items-center gap-1 rounded-[var(--radius-sm)] border border-line bg-surface px-2 py-0.5 text-[11px] font-medium text-ink-2 transition-colors hover:bg-hover hover:text-ink"
      >
        {revealed ? (
          <>
            <EyeOff className="h-3 w-3" aria-hidden="true" />
            <span>Hide</span>
          </>
        ) : (
          <>
            <Eye className="h-3 w-3" aria-hidden="true" />
            <span>Reveal</span>
          </>
        )}
      </button>
    </div>
  );
}
