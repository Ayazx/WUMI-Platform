import { Banner } from "@/components/ui/banner";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { SubmitButton } from "@/components/ui/submit-button";
import { selectedFacilityDetail } from "@/lib/facility-context";
import { createServerSupabase } from "@/lib/supabase/server";
import { createDentalLabCase, updateDentalLabCase } from "./actions";

export const instant = false;

const control = "w-full rounded-[var(--radius-sm)] border border-line-strong bg-surface px-3 py-2 text-sm text-ink";
const label = "grid min-w-0 content-start gap-1.5 text-sm font-medium text-ink-2";
const button = "rounded-[var(--radius-sm)] border border-line-strong bg-raised px-3 py-2 text-sm font-semibold text-ink hover:bg-hover";

const statuses = {
  due: { label: "Awaiting dispatch", next: "dispatched" },
  dispatched: { label: "Dispatched", next: "received" },
  received: { label: "Received", next: "remake" },
  remake: { label: "Remake requested", next: "dispatched" },
} as const;

const errors: Record<string, string> = {
  stale_dental_case: "Someone updated this case. Review its latest status before making another change.",
  dental_case_link_unavailable: "That fitting is unavailable. Select a current dental appointment.",
  dental_case_unavailable: "This case is unavailable at the selected facility.",
  invalid_dental_case_transition: "That update does not follow the current case status.",
  dental_case_due_required: "Enter a new due time for the remake.",
  invalid_dental_case_due_time: "Choose a due time that exists in the facility’s time zone.",
  facility_frozen: "This facility is paused. Contact your administrator before updating the case.",
  not_authorized: "Choose a dental-enabled facility where you have scheduling access.",
  request_conflict: "This request changed after it was saved. Check the existing case before creating another.",
};

type Appointment = { id: string; start_time: string; patient_name: string };
type LabCase = {
  id: string;
  version: number;
  laboratory: string;
  reference: string;
  status: keyof typeof statuses;
  due_at: string;
  fitting_at: string;
  fitting_status: string;
  patient_name: string;
  overdue: boolean;
  fitting_at_risk: boolean;
  needs_fitting: boolean;
};

export default async function DentalLabCases({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string; err?: string }>;
}) {
  const search = await searchParams;
  const supabase = await createServerSupabase();
  const facility = await selectedFacilityDetail(supabase);
  if (!facility) {
    return <EmptyState title="Choose a facility" description="Select an active facility to open dental lab cases." />;
  }
  const { data, error } = await supabase.rpc("api_list_dental_lab_cases", { p_organization_id: facility.id });
  const cases: LabCase[] = data?.cases ?? [];
  const appointments: Appointment[] = data?.appointments ?? [];
  const timeFormat = new Intl.DateTimeFormat("en-PK", {
    timeZone: facility.timezone, dateStyle: "medium", timeStyle: "short",
  });

  return (
    <div className="space-y-6">
      <PageHeader title="Dental lab cases" subtitle={facility.name} backHref="/schedule/dental" backLabel="Dental schedule" />
      {search.err && <Banner tone="warn">{Object.hasOwn(errors, search.err) ? errors[search.err] : "Check the case details and try again."}</Banner>}
      {search.ok === "created" && <Banner>Lab case created.</Banner>}
      {search.ok === "updated" && <Banner>Lab case updated.</Banner>}
      {error || data?.ok !== true ? (
        <EmptyState title="Dental lab cases unavailable" description="Check that dental scheduling is enabled for this facility and that you have scheduling access." />
      ) : (
        <>
          <SectionCard title="Add a lab case" description="Use the lab’s reference code and keep patient details out of lab names and references.">
            {appointments.length === 0 ? (
              <p className="text-sm text-ink-2">Book a dental fitting before adding a lab case.</p>
            ) : (
              <form action={createDentalLabCase} className="grid items-end gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <input type="hidden" name="facility" value={facility.id} />
                <input type="hidden" name="request" value={crypto.randomUUID()} />
                <label className={label}>Fitting
                  <select name="appointment" className={control} required defaultValue="">
                    <option value="">Choose a fitting</option>
                    {appointments.map((appointment) => (
                      <option key={appointment.id} value={appointment.id}>
                        {appointment.patient_name} · {timeFormat.format(new Date(appointment.start_time))}
                      </option>
                    ))}
                  </select>
                </label>
                <label className={label}>Laboratory
                  <input name="lab" required maxLength={100} className={control} />
                </label>
                <label className={label}>Lab reference
                  <input name="ref" required maxLength={48} pattern="[A-Za-z0-9._\x2d]+" className={control} />
                </label>
                <label className={label}>Due in {facility.timezone}
                  <input name="due" type="datetime-local" required className={control} />
                </label>
                <SubmitButton className={button}>Add lab case</SubmitButton>
              </form>
            )}
          </SectionCard>
          <SectionCard title="Case queue" description="Outstanding cases and fittings at risk appear first.">
            {cases.length === 0 ? <p className="text-sm text-ink-2">No lab cases at this facility.</p> : (
              <ul className="divide-y divide-line">
                {cases.map((item) => {
                  const status = statuses[item.status];
                  const needsNewDue = item.status === "received";
                  return (
                    <li key={item.id} className="grid gap-3 py-4 lg:grid-cols-2">
                      <div>
                        <p className="font-semibold">{item.patient_name} · {item.reference}</p>
                        <p className="text-sm text-ink-2">{item.laboratory} · {status.label}</p>
                        <p className="text-sm text-ink-2">Due {timeFormat.format(new Date(item.due_at))}</p>
                        <p className="text-sm text-ink-2">
                          Fitting {timeFormat.format(new Date(item.fitting_at))} · {item.fitting_status}
                        </p>
                        {item.overdue && <p className="text-sm font-semibold text-warn">Overdue</p>}
                        {item.fitting_at_risk && <p className="text-sm font-semibold text-warn">Due at or after the fitting</p>}
                        {item.needs_fitting && <p className="text-sm font-semibold text-warn">Fitting cancelled or missed</p>}
                      </div>
                      <form action={updateDentalLabCase} className="grid items-end gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
                        <input type="hidden" name="facility" value={facility.id} />
                        <input type="hidden" name="case" value={item.id} />
                        <input type="hidden" name="version" value={item.version} />
                        <input type="hidden" name="status" value={status.next} />
                        {needsNewDue && <label className={label}>Remake due in {facility.timezone}
                          <input name="due" type="datetime-local" required className={control} />
                        </label>}
                        <SubmitButton className={button}>
                          {needsNewDue ? "Request remake" : item.status === "dispatched" ? "Mark received" : "Mark dispatched"}
                        </SubmitButton>
                      </form>
                    </li>
                  );
                })}
              </ul>
            )}
          </SectionCard>
        </>
      )}
    </div>
  );
}
