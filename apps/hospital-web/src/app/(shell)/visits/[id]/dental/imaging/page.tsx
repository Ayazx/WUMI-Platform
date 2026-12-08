import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { Banner } from "@/components/ui/banner";
import { SubmitButton } from "@/components/ui/submit-button";
import { createServerSupabase } from "@/lib/supabase/server";
import { selectedFacility } from "@/lib/facility-context";
import { dentalStageButton, dentalStageWorkspaceEnabled } from "@/lib/dental-stage";
import { clinicToday } from "@/lib/clinic-time";
import { linkImagingReference, voidImagingReference } from "./actions";

const modalities = {
  intraoral_radiograph: "Intraoral radiograph",
  panoramic: "Panoramic radiograph",
  cbct: "Cone-beam CT",
  photograph: "Photograph",
  external_report: "External report",
};
type Study = {
  id: string;
  source_system: string;
  external_reference: string;
  modality: keyof typeof modalities;
  study_date: string;
  voided_at: string | null;
};

const field = "w-full rounded-[var(--radius-sm)] border border-line bg-surface px-3 py-2 text-sm text-ink";

export default async function DentalImaging({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ saved?: string; err?: string }>;
}) {
  if (!dentalStageWorkspaceEnabled()) notFound();
  const [{ id }, { saved, err }] = await Promise.all([params, searchParams]);
  const supabase = await createServerSupabase();
  const facility = await selectedFacility(supabase);
  const result = facility ? await supabase.rpc("api_list_dental_imaging_references", {
    p_organization_id: facility.id, p_encounter_id: id,
  }) : null;
  const studies: Study[] = result?.data?.studies ?? [];

  return (
    <div className="space-y-5">
      <PageHeader title="Imaging references" subtitle="Record the reference needed to locate a study in the clinic’s imaging system." backHref={`/visits/${id}/dental`} backLabel="Back to dental treatment" />
      {saved === "yes" && <Banner>Imaging references updated.</Banner>}
      {(saved === "no" || err) && <Banner tone="warn">The reference could not be updated. Check the identifiers, that the study date is not in the future, and that this visit is still open to you.</Banner>}
      {!result?.data?.ok ? <Banner tone="warn">Imaging references are unavailable for this visit.</Banner> : (
        <>
          {result.data.can_link && (
            <SectionCard title="Link an external study">
              <form action={linkImagingReference.bind(null, id)} className="space-y-3">
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="grid gap-1 text-sm">Imaging system code
                    <input required name="source" className={field} maxLength={32} pattern="[A-Za-z][A-Za-z0-9\-]{0,31}"
                      title="Start with a letter; letters, numbers and hyphens only" aria-describedby="imaging-source-hint" />
                    <span id="imaging-source-hint" className="text-xs text-ink-2">Letters, numbers and hyphens, for example PEARL-PACS.</span>
                  </label>
                  <label className="grid gap-1 text-sm">External study reference
                    <input required name="reference" className={field} maxLength={80} pattern="[A-Za-z0-9][A-Za-z0-9._\-]{0,79}"
                      title="Letters, numbers, dots, underscores and hyphens; no spaces" />
                  </label>
                  <label className="grid gap-1 text-sm">Study type
                    <select required name="modality" className={field}>
                      {Object.entries(modalities).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                    </select>
                  </label>
                  <label className="grid gap-1 text-sm">Study date<input required type="date" name="date" max={clinicToday()} className={field} /></label>
                </div>
                <SubmitButton className={dentalStageButton}>Link study</SubmitButton>
              </form>
            </SectionCard>
          )}
          <SectionCard title="Study references">
            {studies.length === 0 ? <p>No studies have been linked.</p> : (
              <ul className="divide-y divide-line">
                {studies.map(study => (
                  <li className="flex flex-wrap items-start justify-between gap-3 py-3" key={study.id}>
                    <div className="min-w-0">
                      <p className="font-medium">{modalities[study.modality]} · {study.study_date}</p>
                      <p className="break-all text-sm text-ink-3">{study.source_system} · {study.external_reference}</p>
                      {study.voided_at && <p className="text-sm text-ink-3">Link withdrawn</p>}
                    </div>
                    {result.data.can_void && !study.voided_at && (
                      <form action={voidImagingReference.bind(null, id)}>
                        <input type="hidden" name="referenceId" value={study.id} />
                        <SubmitButton className={dentalStageButton}>Withdraw link</SubmitButton>
                      </form>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </SectionCard>
        </>
      )}
    </div>
  );
}
