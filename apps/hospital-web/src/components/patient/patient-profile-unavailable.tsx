"use client";

import { useTransition, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";

export function PatientProfileUnavailable({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  // These pages use the signed-in account and independently load their own authorization.
  const accountPage = pathname === "/patient/security" || pathname === "/patient/family";
  return (
    <div className="space-y-5">
      <div role="status" className="rounded-[var(--radius-md)] border border-warn/40 bg-warn-surface p-4 text-sm text-ink">
        <p className="font-semibold">Your patient profile could not be loaded.</p>
        <button type="button" disabled={pending} onClick={() => startTransition(() => router.refresh())}
          className="mt-2 rounded-[var(--radius-sm)] border border-line-strong bg-raised px-3 py-2 text-sm font-medium text-ink hover:bg-hover disabled:opacity-60">
          {pending ? "Loading…" : "Try again"}
        </button>
      </div>
      {accountPage && children}
    </div>
  );
}
