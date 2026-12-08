import { Banner } from "@/components/ui/banner";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { SubmitButton } from "@/components/ui/submit-button";
import { selectedFacilityDetail } from "@/lib/facility-context";
import { createServerSupabase } from "@/lib/supabase/server";
import { completeDentalFollowup } from "./actions";

export const instant = false;

const categories = {
  callback: "Patient requested a callback",
  noshow: "Missed visit",
  delivery_review: "Review reminder delivery",
} as const;

type Followup = {
  appointment_id: string;
  created_at: string;
  start_time: string;
  patient_name: string | null;
  kind: keyof typeof categories;
};

export default async function DentalFollowupsPage({ searchParams }: {
  searchParams: Promise<{ result?: string }>;
}) {
  const supabase = await createServerSupabase();
  const facility = await selectedFacilityDetail(supabase);
  if (!facility) return <EmptyState title="Choose a facility" description="Select an active facility to review dental follow-ups." />;
  const { data, error } = await supabase.rpc("api_list_dental_whatsapp_followups", { p_organization_id: facility.id });
  const rows: Followup[] = Array.isArray(data) ? data : [];
  const { result } = await searchParams;
  const format = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: facility.timezone });
  return (
    <div className="space-y-5">
      <PageHeader title="Dental follow-ups" subtitle={facility.name} backHref="/schedule/dental" backLabel="Dental schedule" />
      {result === "closed" && <Banner tone="success">Follow-up completed.</Banner>}
      {result === "error" && <Banner tone="warn">The follow-up could not be completed. Refresh the queue and try again.</Banner>}
      {error || data === null ? <EmptyState title="Follow-ups unavailable" description="Check that your role can schedule dental appointments at this facility." /> :
        rows.length === 0 ? <EmptyState title="No follow-ups" description="Callbacks, missed visits and reminder delivery exceptions appear here." /> :
          rows.map(item => (
            <SectionCard key={`${item.appointment_id}-${item.kind}`} title={categories[item.kind]}>
              <p className="text-sm text-ink"> {item.patient_name ?? "Patient record"} · {format.format(new Date(item.start_time))}</p>
              <p className="text-sm text-ink-3">Appointment reference {item.appointment_id.slice(-8)}</p>
              <form action={completeDentalFollowup} className="mt-3 flex flex-wrap items-end gap-3">
                <input type="hidden" name="facility" value={facility.id} />
                <input type="hidden" name="appointment" value={item.appointment_id} />
                <input type="hidden" name="kind" value={item.kind} />
                <label className="grid gap-1 text-sm text-ink">
                  Result
                  <select required name="disposition" defaultValue="" className="rounded-[var(--radius-sm)] border border-line-strong bg-surface p-2">
                    <option value="" disabled>Select a result</option>
                    <option value="patient_reached">Patient reached</option>
                    <option value="unable_to_reach">Unable to reach</option>
                    <option value="resolved_in_portal">Resolved in Wumi</option>
                  </select>
                </label>
                <SubmitButton className="rounded-[var(--radius-sm)] bg-accent px-3 py-2 text-sm font-semibold text-accent-fg">Complete follow-up</SubmitButton>
              </form>
            </SectionCard>
          ))}
    </div>
  );
}
