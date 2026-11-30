"use client";

import { Printer } from "lucide-react";
import { useHydrated } from "@/lib/use-hydrated";

type PrintButtonProps = {
  label?: string;
  className?: string;
};

/** Printing needs a click handler, so it needs hydration. Same rule as every other control. */
export function PrintButton({ label = "Print", className }: PrintButtonProps) {
  const hydrated = useHydrated();
  return (
    <button
      type="button"
      disabled={!hydrated}
      onClick={() => window.print()}
      className={
        className ??
        "print:hidden inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-line-strong bg-raised px-3 py-1.5 text-xs font-medium text-ink-2 transition-colors duration-150 hover:bg-hover hover:text-ink disabled:opacity-50"
      }
    >
      <Printer className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </button>
  );
}
