"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, X } from "lucide-react";

/** "Finish setting up your profile" card on the patient home, driven by the server's next_step. */
export function OnboardingCard({
  title,
  description,
  action,
  href,
  percent,
}: {
  title: string;
  description: string;
  action: string;
  href: string;
  percent: number;
}) {
  const [hidden, setHidden] = useState(false);
  if (hidden) return null;
  return (
    <section
      aria-labelledby="onboarding-card-title"
      className="rounded-[var(--radius-md)] border border-accent-ink/35 bg-raised p-5 shadow-[var(--lift-sm)]"
    >
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium text-ink-3">Finish setting up your profile</p>
          <h2 id="onboarding-card-title" className="mt-1 text-base font-semibold text-ink">{title}</h2>
          <p className="mt-1 text-sm text-ink-2">{description}</p>
        </div>
        <button
          type="button"
          onClick={() => setHidden(true)}
          aria-label="Hide for now"
          className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[var(--radius-sm)] text-ink-3 hover:bg-hover hover:text-ink"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
      <div
        role="progressbar"
        aria-label="Profile setup progress"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        className="mt-4 h-1.5 w-full overflow-hidden rounded-full bg-sunken"
      >
        <div className="h-full rounded-full bg-accent" style={{ width: `${Math.max(percent, 5)}%` }} />
      </div>
      <Link
        href={href}
        className="mt-4 inline-flex min-h-11 items-center gap-1.5 rounded-[var(--radius-sm)] bg-accent px-4 py-2 text-sm font-semibold text-accent-fg hover:bg-accent-hover"
      >
        <span>{action}</span>
        <ArrowRight className="h-4 w-4" aria-hidden="true" />
      </Link>
    </section>
  );
}
