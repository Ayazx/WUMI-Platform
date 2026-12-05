import { Suspense } from "react";
import "./patient-forms.css";
import { PatientShell } from "@/components/patient-shell";

export default function PatientPortalLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-surface p-8 text-sm text-ink-3">
          Loading your Wumi Health portal…
        </div>
      }
    >
      <PatientShell>{children}</PatientShell>
    </Suspense>
  );
}
