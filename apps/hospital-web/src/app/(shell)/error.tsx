"use client";

import Link from "next/link";
import { Banner } from "@/components/ui/banner";

export default function ShellError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="max-w-lg space-y-4 py-8">
      <Banner tone="danger">
        Something went wrong while loading this workstation screen.
        {error.digest ? ` (${error.digest})` : ""}
      </Banner>
      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          onClick={() => reset()}
          className="rounded-[var(--radius-sm)] bg-accent px-4 py-2 text-sm font-medium text-ink hover:bg-accent-hover"
        >
          Try again
        </button>
        <Link
          href="/"
          className="rounded-[var(--radius-sm)] border border-line-strong px-4 py-2 text-sm text-ink-2 hover:bg-raised"
        >
          Return to overview
        </Link>
      </div>
    </div>
  );
}
