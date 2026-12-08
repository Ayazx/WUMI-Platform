import Link from "next/link";
import { Banner } from "@/components/ui/banner";
import { SectionCard } from "@/components/ui/section-card";
import { refusal } from "@/lib/errors";
import { createServerSupabase } from "@/lib/supabase/server";
import { firstOpenSection, loadIntake, progress } from "../health-history/intake-data";
import { IntakeReviewList } from "../health-history/intake-views";

const BUTTON =
  "inline-flex min-h-11 items-center rounded-[var(--radius-sm)] bg-accent px-4 text-sm font-semibold text-accent-fg hover:bg-accent-hover";

/** The patient's own health-history answers, read back with an Edit link per section. */
export async function MedicalProfile() {
  const supabase = await createServerSupabase();
  const { intake, error } = await loadIntake(supabase, { patientId: null });
  if (!intake) return <Banner tone="warn">Your medical profile could not be loaded. {refusal(error)}</Banner>;

  const p = progress(intake);
  const started = intake.sections.some((s) => s.status !== "not_started");
  const next = firstOpenSection(intake);
  const sentOn = intake.submitted_at
    ? new Date(intake.submitted_at).toLocaleDateString("en-GB", { dateStyle: "medium", timeZone: "Asia/Karachi" })
    : null;

  return (
    <SectionCard
      title="Medical profile"
      titleId="medical-profile-heading"
      description="What you told us about your health. It shows as “reported by you” until a clinician confirms it."
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-ink-2">
            {p.done} of {p.total} sections answered. {sentOn ? `Sent to your care team on ${sentOn}.` : "Not sent to your care team yet."}
          </p>
          {!started ? (
            <Link href="/patient/health-history" className={BUTTON}>Set up your medical profile</Link>
          ) : next !== "review" ? (
            <Link href={`/patient/health-history/${next}`} className={BUTTON}>Continue where you left off</Link>
          ) : (
            <Link href="/patient/health-history/review" className={BUTTON}>{sentOn ? "Review and send again" : "Review and send"}</Link>
          )}
        </div>
        {started ? (
          <IntakeReviewList intake={intake} hrefFor={(key) => `/patient/health-history/${key}`} />
        ) : (
          <p className="text-sm text-ink-2">
            You have not added anything yet. It takes 10 to 15 minutes, every section can be skipped, and you can save and come back.
          </p>
        )}
      </div>
    </SectionCard>
  );
}
