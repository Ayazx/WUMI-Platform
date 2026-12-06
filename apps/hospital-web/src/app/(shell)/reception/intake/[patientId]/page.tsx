import { notFound } from "next/navigation";
import { Banner } from "@/components/ui/banner";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { refusal } from "@/lib/errors";
import { selectedFacility } from "@/lib/facility-context";
import { createServerSupabase } from "@/lib/supabase/server";
import { forParam, loadIntake, neighbours, sectionOf } from "@/app/(patient)/patient/health-history/intake-data";
import { IntakeOverview, IntakeReviewList } from "@/app/(patient)/patient/health-history/intake-views";
import { SECTION_KEYS, SECTION_META, type IntakeSection } from "@/app/(patient)/patient/health-history/labels";
import { SectionForm } from "@/app/(patient)/patient/health-history/section-form";
import { SubmitIntakeForm } from "@/app/(patient)/patient/health-history/submit-form";

export const instant = false;

/** Staff-assisted intake: reception or a nurse completes the same sections with the patient at the desk. */
export default async function ReceptionIntakePatientPage({
  params,
  searchParams,
}: {
  params: Promise<{ patientId: string }>;
  searchParams: Promise<{ section?: string; done?: string }>;
}) {
  const [{ patientId: raw }, sp] = await Promise.all([params, searchParams]);
  const patientId = forParam(raw);
  if (!patientId) notFound();
  const base = `/reception/intake/${patientId}`;
  const section = sp.section && ((SECTION_KEYS as string[]).includes(sp.section) || sp.section === "review") ? sp.section : null;

  const supabase = await createServerSupabase();
  const facility = await selectedFacility(supabase);
  const { intake, error } = facility
    ? await loadIntake(supabase, { patientId, facilityId: facility.organization_id })
    : { intake: null, error: "not_authorized" };
  const hrefFor = (key: string) => `${base}?section=${key}`;
  const state = intake && section && section !== "review" ? sectionOf(intake, section) : undefined;

  return (
    <div className="space-y-6">
      <PageHeader
        kicker="Staff-assisted intake"
        backHref={section ? base : "/reception/intake"}
        backLabel={section ? "All sections" : "Patient intake"}
        title={section === "review" ? "Review and submit" : section ? SECTION_META[section as IntakeSection].title : "Health history"}
        subtitle="Ask each question in the patient's words and record their answers. Everything stays marked as reported by the patient until a clinician confirms it."
      />
      {sp.done === "1" && <Banner tone="success">Intake submitted. The care team will see it in the visit.</Banner>}
      {!intake ? (
        <Banner tone="warn">This intake could not be opened here. {refusal(error)}</Banner>
      ) : section === "review" ? (
        <>
          <SectionCard title="Answers so far" titleId="staff-intake-review">
            <IntakeReviewList intake={intake} hrefFor={hrefFor} />
          </SectionCard>
          <SectionCard title="Submit for the patient" titleId="staff-intake-submit">
            <SubmitIntakeForm patientId={patientId} mode="staff_assisted" staff
              initialShare={intake.share_with_future_providers ?? true} doneHref={`${base}?done=1`} />
          </SectionCard>
        </>
      ) : section && state ? (
        <SectionCard>
          <SectionForm
            key={`${section}:${state.version}`}
            section={section as IntakeSection}
            patientId={patientId}
            baseVersion={state.version}
            answers={state.payload.answers ?? {}}
            items={state.payload.items ?? []}
            locked={state.locked_items ?? []}
            nextHref={hrefFor(neighbours(section as IntakeSection).next)}
            hubHref={base}
          />
        </SectionCard>
      ) : (
        <IntakeOverview intake={intake} hrefFor={hrefFor} reviewHref={hrefFor("review")} />
      )}
    </div>
  );
}
