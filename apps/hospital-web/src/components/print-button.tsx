"use client";

import { Printer } from "lucide-react";
import { useHydrated } from "@/lib/use-hydrated";

type PrintButtonProps = {
  label?: string;
  className?: string;
  /** Print only the nearest enclosing article (one certificate), not the whole page. */
  onlyEnclosing?: boolean;
};

/** Printing needs a click handler, so it needs hydration. Same rule as every other control. */
export function PrintButton({ label = "Print", className, onlyEnclosing = false }: PrintButtonProps) {
  const hydrated = useHydrated();
  return (
    <button
      type="button"
      disabled={!hydrated}
      onClick={(event) => {
        const target = onlyEnclosing ? event.currentTarget.closest("article") : null;
        if (target) {
          const root = document.documentElement;
          target.classList.add("print-target");
          root.classList.add("print-one");
          window.addEventListener(
            "afterprint",
            () => {
              target.classList.remove("print-target");
              root.classList.remove("print-one");
            },
            { once: true },
          );
        }
        window.print();
      }}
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
