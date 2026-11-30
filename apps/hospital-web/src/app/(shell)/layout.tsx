import { Suspense } from "react";
import { Shell } from "@/components/shell";

/** ADR-0016 S-1 — the shell mounts once for every protected route. */
export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<div className="min-h-screen bg-surface p-8 text-ink-3">Loading workstation…</div>}>
      <Shell>{children}</Shell>
    </Suspense>
  );
}
