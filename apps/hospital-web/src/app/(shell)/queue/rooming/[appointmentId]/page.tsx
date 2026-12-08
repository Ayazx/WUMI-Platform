import Link from "next/link";
import { notFound } from "next/navigation";
import { Banner } from "@/components/ui/banner";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { SubmitButton } from "@/components/ui/submit-button";
import { refusal } from "@/lib/errors";
import { selectedFacilityDetail } from "@/lib/facility-context";
import { createServerSupabase } from "@/lib/supabase/server";
import { recordRoomingVitals } from "../actions";
import { ROOMING_FIELDS, ROOMING_METHODS, type RoomingRecord } from "../measurements";
import { RoomingReadings } from "../readings";
import { BloodPressurePair } from "@/components/ui/blood-pressure-pair";

const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const fieldClass = "w-full rounded-[var(--radius-sm)] border border-line-strong bg-surface px-3 py-2 text-sm text-ink";

export default async function RoomingPage({
  params, searchParams,
}: {
  params: Promise<{ appointmentId: string }>;
  searchParams: Promise<{ err?: string; receipt?: string }>;
}) {
  const [{ appointmentId }, query] = await Promise.all([params, searchParams]);
  if (!uuid.test(appointmentId)) notFound();
  const supabase = await createServerSupabase();
  const facility = await selectedFacilityDetail(supabase);
  if (!facility) notFound();
  const { data, error } = await supabase.rpc("api_get_appointment_rooming", {
    p_organization_id: facility.id,
    p_appointment_id: appointmentId,
  });
  const record = data as RoomingRecord | null;
  if (!record?.found || record.appointment_id !== appointmentId || error) notFound();
  const receipt = record.batches.some((batch) => batch.id === query.receipt);

  return (
    <div className="space-y-6">
      <PageHeader title="Rooming vitals" subtitle={`${record.patient_label || "Verified arrival"} · ${facility.name}`}
        actions={<Link href="/queue" className="text-sm font-semibold text-accent-ink hover:underline">Back to waiting room</Link>}
      />
      {query.err && <Banner tone="warn">{refusal(query.err)}</Banner>}
      {receipt && <Banner>Rooming readings recorded for clinician review.</Banner>}
      {record.can_record && (
        <SectionCard title="Record a measured set" description="Enter measured values only. Leave unmeasured items blank. A blood-pressure entry needs both readings.">
          <form action={recordRoomingVitals} className="space-y-4">
            <input type="hidden" name="appointmentId" value={appointmentId} />
            <input type="hidden" name="patientId" value={record.patient_id} />
            <input type="hidden" name="facilityId" value={facility.id} />
            <input type="hidden" name="requestId" value={crypto.randomUUID()} />
            <BloodPressurePair />
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              {ROOMING_FIELDS.map((field) => (
                <label key={field.key} className="space-y-1 text-sm text-ink-2">
                  <span>{field.label} ({field.unit})</span>
                  <input name={field.key} type="number" step={field.step} min={field.min} max={field.max} className={fieldClass} />
                </label>
              ))}
              <label className="space-y-1 text-sm text-ink-2">
                <span>Measurement method</span>
                <select name="method" className={fieldClass}>
                  {ROOMING_METHODS.map((method) => <option key={method.value} value={method.value}>{method.label}</option>)}
                </select>
              </label>
            </div>
            <label className="flex items-start gap-2 text-sm text-ink-2">
              <input type="checkbox" name="measuredNow" value="1" required className="mt-1 accent-accent" />
              <span>I measured these vitals now for this patient.</span>
            </label>
            <SubmitButton className="rounded-[var(--radius-sm)] bg-accent px-4 py-2 text-sm font-semibold text-accent-fg hover:bg-accent-hover">
              Record rooming vitals
            </SubmitButton>
          </form>
        </SectionCard>
      )}
      <SectionCard title="Staff-captured measurements" description="These values are awaiting clinical review. A new set does not overwrite an earlier set.">
        <RoomingReadings batches={record.batches} timeZone={record.timezone} />
      </SectionCard>
    </div>
  );
}
