import { notFound } from "next/navigation";
import { Banner } from "@/components/ui/banner";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { refusal } from "@/lib/errors";
import { createServerSupabase } from "@/lib/supabase/server";
import { forParam, loadIntake, neighbours, sectionOf } from "../intake-data";
import { SECTION_KEYS, SECTION_META, type IntakeSection } from "../labels";
import { SectionForm } from "../section-form";

export const instant = false;

export default async function HealthHistorySectionPage({
  params,
  searchParams,
}: {
  params: Promise<{ section: string }>;
  searchParams: Promise<{ for?: string }>;
}) {
  const [{ section: raw }, sp] = await Promise.all([params, searchParams]);
  if (!(SECTION_KEYS as string[]).includes(raw)) notFound();
  const section = raw as IntakeSection;
  const forId = forParam(sp.for);
  const q = forId ? `?for=${forId}` : "";
  const supabase = await createServerSupabase();
  const { intake, error } = await loadIntake(supabase, { patientId: forId });
  const state = intake ? sectionOf(intake, section) : undefined;
  const { next } = neighbours(section);
  const meta = SECTION_META[section];
  const step = SECTION_KEYS.indexOf(section) + 1;

  return (
    <div className="space-y-6">
      <PageHeader
        backHref={`/patient/health-history${q}`}
        backLabel="All sections"
        kicker={`Step ${step} of ${SECTION_KEYS.length}`}
        title={meta.title}
        subtitle={meta.help}
      />
      {!intake || !state ? (
        <Banner tone="warn">This section could not be loaded. {refusal(error)}</Banner>
      ) : (
        <SectionCard>
          <SectionForm
            key={`${section}:${state.version}`}
            section={section}
            patientId={forId}
            baseVersion={state.version}
            answers={state.payload.answers ?? {}}
            items={state.payload.items ?? []}
            locked={state.locked_items ?? []}
            nextHref={`/patient/health-history/${next}${q}`}
            hubHref={`/patient/health-history${q}`}
            documentsHref="/patient/reports"
          />
        </SectionCard>
      )}
    </div>
  );
}
