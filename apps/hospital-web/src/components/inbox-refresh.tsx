"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/**
 * G-58 — re-render a claimed inbox so a newly claimed item appears without a manual reload.
 *
 * The interval is read from the database (public.inbox_poll_interval_seconds), so both desks
 * poll at the same server-affordable rate. [UNVERIFIED]: 30s is a conservative default, not a
 * measured p95 — see migration …0173. A hidden tab does no work at all.
 */
export function InboxRefresh({ intervalSeconds }: { intervalSeconds: number }) {
  const router = useRouter();

  useEffect(() => {
    if (!Number.isFinite(intervalSeconds) || intervalSeconds <= 0) return;
    const id = window.setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, intervalSeconds * 1000);
    return () => window.clearInterval(id);
  }, [intervalSeconds, router]);

  return null;
}
