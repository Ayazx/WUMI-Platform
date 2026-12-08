"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";

export function RetryPatientLoad() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => startTransition(() => router.refresh())}
      className="mt-2 inline-flex min-h-11 items-center rounded-[var(--radius-sm)] border border-line-strong bg-raised px-3 py-2 text-sm font-medium text-ink hover:bg-hover disabled:opacity-60"
    >
      {pending ? "Retrying…" : "Try again"}
    </button>
  );
}
