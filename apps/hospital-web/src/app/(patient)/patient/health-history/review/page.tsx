import { Banner } from "@/components/ui/banner";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { refusal } from "@/lib/errors";
import { createServerSupabase } from "@/lib/supabase/server";
import { forParam, loadIntake } from "../intake-data";
import { IntakeReviewList } from "../intake-views";
import { SubmitIntakeForm } from "../submit-form";

export const instant = false;

export default async function HealthHistoryReviewPage({ searchParams }: { searchParams: Promise<{ for?: string }> }) {
  const sp = await searchParams;
  const forId = forParam(sp.for);
  const q = forId ? `?for=${forId}` : "";
  const supabase = await createServerSupabase();
  const { intake, error } = await loadIntake(supabase, { patientId: forId });

  return (
    <div className="space-y-6">
      <PageHeader
        backHref={`/patient/health-history${q}`}
        backLabel="All sections"
        kicker={`Step 15 of 15`}
        title="Review and submit"
        subtitle="Check each section, then send it to your care team. You can change answers after sending."
      />
      {!intake ? (
        <Banner tone="warn">Your health history could not be loaded. {refusal(error)}</Banner>
      ) : (
        <>
          <SectionCard title="What you told us" titleId="intake-review">
            <IntakeReviewList intake={intake} hrefFor={(key) => `/patient/health-history/${key}${q}`} />
          </SectionCard>
          <SectionCard title="Send to your care team" titleId="intake-submit">
            <SubmitIntakeForm
              patientId={forId}
              mode={intake.acting_as ?? "self"}
              initialShare={intake.share_with_future_providers ?? true}
              doneHref={`/patient/health-history${q}${q ? "&" : "?"}done=1`}
            />
          </SectionCard>
        </>
      )}
    </div>
  );
}
