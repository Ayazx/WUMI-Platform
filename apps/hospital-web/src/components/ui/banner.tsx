"use client";

import { useState } from "react";
import { X } from "lucide-react";

const tones = {
  success: "border-success/35 bg-success-surface text-success",
  warn: "border-warn/35 bg-warn-surface text-warn",
  danger: "border-danger/35 bg-danger-surface text-danger",
} as const;

export type BannerTone = keyof typeof tones;

/**
 * Persistent message strip. Refusals must be readable, not a toast that vanishes
 * before it is read (WF-09). Announced to screen readers (role="status").
 */
export function Banner({
  tone = "success",
  children,
  className = "",
}: {
  tone?: BannerTone;
  children: React.ReactNode;
  className?: string;
}) {
  const [dismissed, setDismissed] = useState(false);

  if (dismissed) return null;

  return (
    <div
      role="status"
      className={`mb-5 flex items-start gap-2.5 rounded-[var(--radius-md)] border px-3.5 py-2.5 text-sm font-medium leading-relaxed shadow-[var(--lift-sm)] transition-colors duration-150 ease-[var(--ease-out-expo)] ${tones[tone]} ${className}`.trim()}
    >
      <span
        aria-hidden="true"
        className="mt-2 inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-current"
      />
      <span className="min-w-0 flex-1">{children}</span>
      <button
        type="button"
        onClick={() => setDismissed(true)}
        aria-label="Dismiss notice"
        className="ml-auto -mr-1 -mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-[var(--radius-sm)] text-current opacity-70 transition-opacity duration-150 hover:opacity-100 focus-visible:opacity-100"
      >
        <X className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
    </div>
  );
}
