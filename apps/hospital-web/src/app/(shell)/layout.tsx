import { Shell } from "@/components/shell";

/** ADR-0016 S-1 — the shell mounts once for every protected route. */
export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return <Shell>{children}</Shell>;
}
