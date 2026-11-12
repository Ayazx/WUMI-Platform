"use client";

import { useHydrated } from "@/lib/use-hydrated";

/** Printing needs a click handler, so it needs hydration. Same rule as every other control. */
export function PrintButton() {
  const hydrated = useHydrated();
  return (
    <button
      type="button"
      disabled={!hydrated}
      onClick={() => window.print()}
      className="rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
    >
      Print
    </button>
  );
}
