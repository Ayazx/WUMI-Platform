"use client";

import Link from "next/link";
import { AlertTriangle, RotateCcw } from "lucide-react";

export default function PatientPortalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="mx-auto max-w-lg rounded-[var(--radius-md)] border border-danger/35 bg-raised p-6 text-center shadow-[var(--lift-sm)]">
      <div className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-full border border-danger/35 bg-danger-surface text-danger">
        <AlertTriangle className="h-5 w-5" aria-hidden="true" />
      </div>
      <h1 className="text-lg font-semibold text-ink">
        Unable to load this health view
      </h1>
      <p className="mt-1.5 text-sm text-ink-3">
        A temporary connection issue interrupted loading your record. No data was modified.
      </p>
      <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
        <button
          type="button"
          onClick={reset}
          className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] bg-accent px-4 py-2 text-sm font-semibold text-accent-fg hover:bg-accent-hover"
        >
          <RotateCcw className="h-4 w-4" aria-hidden="true" />
          <span>Try again</span>
        </button>
        <Link
          href="/patient"
          className="inline-flex items-center rounded-[var(--radius-sm)] border border-line-strong bg-surface px-4 py-2 text-sm font-medium text-ink-2 hover:bg-hover"
        >
          Return to Health Insights
        </Link>
      </div>
    </div>
  );
}
