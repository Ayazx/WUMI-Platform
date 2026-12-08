import { Banner } from "@/components/ui/banner";
import { PageHeader } from "@/components/ui/page-header";
import { createServerSupabase } from "@/lib/supabase/server";
import Link from "next/link";
import { firstOpenSection, forParam, intakeLoadMessage, loadIntake } from "./intake-data";
import { IntakeOverview } from "./intake-views";

export const instant = false;

export default async function HealthHistoryPage({ searchParams }: { searchParams: Promise<{ for?: string; done?: string }> }) {
  const sp = await searchParams;
  const forId = forParam(sp.for);
  const q = forId ? `?for=${forId}` : "";
  const supabase = await createServerSupabase();
  const { intake, error } = await loadIntake(supabase, { patientId: forId });

  return (
    <div className="space-y-6">
      <PageHeader
        title={(intake ? intake.acting_as === "proxy" : Boolean(forId)) ? "Health history for someone you care for" : "Your health history"}
        subtitle="Tell your care team about allergies, medicines and past illness before your visit. Every section can be skipped, and “I don't know” is a fine answer."
      />
      {sp.done === "1" && <Banner tone="success">Thank you. Your health history was sent. A clinician will review it at your visit.</Banner>}
      {!intake ? (
        <Banner tone="warn">{intakeLoadMessage(error, "Your health history could not be loaded.")}</Banner>
      ) : (
        <>
          {intake.submitted_at && (
            <p className="text-sm text-ink-2">
              Last sent on {new Date(intake.submitted_at).toLocaleDateString("en-GB", { dateStyle: "medium", timeZone: "Asia/Karachi" })}. You can still update any section and send again.
            </p>
          )}
          {!forId && intake.sections.some((s) => s.status !== "not_started") && (
            <Link href="/patient/profile?section=medical" className="block text-sm font-semibold text-accent-ink underline">
              See everything you told us in your Medical profile
            </Link>
          )}
          <Link
            href={`/patient/health-history/${firstOpenSection(intake)}${q}`}
            className="inline-flex min-h-11 items-center rounded-[var(--radius-sm)] bg-accent px-4 text-sm font-semibold text-accent-fg"
          >
            {intake.sections.some((s) => s.status !== "not_started") ? "Continue where you left off" : "Start"}
          </Link>
          <IntakeOverview
            intake={intake}
            hrefFor={(key) => `/patient/health-history/${key}${q}`}
            reviewHref={`/patient/health-history/review${q}`}
          />
        </>
      )}
    </div>
  );
}
