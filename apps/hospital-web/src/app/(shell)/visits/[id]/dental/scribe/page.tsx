import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/page-header";
import { dentalScribeSettings } from "@/lib/dental-scribe-config";
import { selectedFacility } from "@/lib/facility-context";
import { createServerSupabase } from "@/lib/supabase/server";
import { isUuid } from "../chart-contract";
import { ScribeDraftForm } from "./scribe-draft-form";

export const instant = false;

export default async function DentalScribePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const supabase = await createServerSupabase();
  const facility = await selectedFacility(supabase);
  const settings = facility && dentalScribeSettings(facility.organization_id);
  if (!facility || !settings) notFound();
  const access = await supabase.rpc("api_authorize_dental_scribe", {
    p_organization_id: facility.organization_id,
    p_encounter_id: id,
  });
  if (access.error || access.data?.ok !== true) notFound();

  return (
    <div className="space-y-5">
      <PageHeader title="Dental scribe draft" subtitle={facility.name}
        backHref={`/visits/${id}/dental`} backLabel="Back to dental treatment" />
      <ScribeDraftForm encounterId={id} audioEnabled={settings.transcriptionModel !== null} />
    </div>
  );
}
