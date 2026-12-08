import Link from "next/link";
import { ArrowLeft, CalendarClock, Clock } from "lucide-react";
import { Banner } from "@/components/ui/banner";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { SubmitButton } from "@/components/ui/submit-button";
import { refusal } from "@/lib/errors";
import { selectedFacilityDetail } from "@/lib/facility-context";
import { WEEKDAYS } from "@/lib/practitioner-onboarding";
import { createServerSupabase } from "@/lib/supabase/server";
import { saveClinicAvailability } from "./actions";

export const instant = false;

type WeeklyRow = {
  id: string;
  weekday: number;
  starts_at_local: string;
  ends_at_local: string;
  slot_minutes: number;
  active: boolean;
};

const INPUT_CLASS =
  "w-full rounded-[var(--radius-sm)] border border-line-strong bg-sunken px-3 py-2 text-sm text-ink transition-colors focus:border-accent-ink font-sans font-normal normal-case tracking-normal";

const SLOT_OPTIONS = [10, 15, 20, 30, 45, 60] as const;

export default async function ScheduleAvailabilityPage({
  searchParams,
}: {
  searchParams: Promise<{ practitioner?: string; ok?: string; err?: string }>;
}) {
  const sp = await searchParams;
  const supabase = await createServerSupabase();

  const facility = await selectedFacilityDetail(supabase);
  // Only this facility's clinicians, named even when they joined by invite (migration 271).
  const { data: clinicianRows, error: practitionersError } = facility
    ? await supabase.rpc("api_list_facility_clinicians", { p_organization_id: facility.id })
    : { data: null, error: null };
  const practitioners = (Array.isArray(clinicianRows) ? clinicianRows : []) as { id: string; label: string }[];
  const practitioner = practitioners.find((p) => p.id === sp.practitioner) ?? practitioners[0];
  const practitionerId = practitioner?.id;
  const clinicianName = practitioner?.label ?? "Selected clinician";

  const editor =
    facility && practitionerId
      ? await supabase.rpc("api_get_availability_editor", {
          p_practitioner_id: practitionerId,
          p_organization_id: facility.id,
        })
      : { data: null, error: null };

  // Reception without availability.write sees the hours but cannot save them (the RPC refuses).
  const { data: canEdit } = facility
    ? await supabase.rpc("api_has_permission", { p_facility_id: facility.id, p_permission: "availability.write" })
    : { data: false };

  const weekly = ((editor.data as { weekly?: WeeklyRow[] } | null)?.weekly ?? []) as WeeklyRow[];
  const firstForDay = (weekday: number) => weekly.find((r) => r.weekday === weekday);
  const defaultSlotMinutes = weekly.find((r) => r.active)?.slot_minutes ?? weekly[0]?.slot_minutes ?? 30;
  const hasSplitDays = weekly.length > new Set(weekly.map((r) => r.weekday)).size;

  return (
    <div className="space-y-6">
      <PageHeader
        kicker="Front desk · Schedule"
        title="Clinician availability & booking hours"
        subtitle={`${facility?.name ?? "No facility"} · Publish weekly windows so patients and reception can book slots online.`}
        actions={
          <Link
            href="/schedule"
            className="inline-flex items-center gap-2 rounded-[var(--radius-sm)] border border-line-strong bg-raised px-3.5 py-2 text-xs font-semibold text-ink transition-colors hover:bg-hover"
          >
            <ArrowLeft className="h-3.5 w-3.5 text-accent-ink" aria-hidden="true" />
            <span>Back to schedule</span>
          </Link>
        }
      />

      {sp.ok === "saved" && (
        <Banner tone="success">
          Weekly booking hours saved for {clinicianName}. Open slots are now live for reception and patient self-booking.
        </Banner>
      )}
      {sp.ok === "closed" && (
        <Banner tone="success">
          {clinicianName} now has no booking hours. New bookings are closed; visits already booked stay.
        </Banner>
      )}
      {(sp.err || practitionersError || editor.error) && (
        <Banner tone="warn">
          {refusal(sp.err ?? practitionersError?.message ?? editor.error?.message)}
        </Banner>
      )}

      {!facility || !practitionerId ? (
        <SectionCard>
          <EmptyState
            icon={<CalendarClock className="h-5 w-5" aria-hidden="true" />}
            title="No active clinician found"
            description="Select a facility with at least one active clinician to configure weekly booking hours."
          />
        </SectionCard>
      ) : (
        <>
          {practitioners && practitioners.length > 1 && (
            <SectionCard
              title="Select clinician"
              description="Choose which clinician's weekly booking hours to view or update."
            >
              <form method="get" className="flex flex-wrap items-end gap-3">
                <label className="grid min-w-[240px] flex-1 gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-3">
                  <span>Clinician</span>
                  <select name="practitioner" defaultValue={practitionerId} className={INPUT_CLASS}>
                    {practitioners.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                </label>
                <button
                  type="submit"
                  className="rounded-[var(--radius-sm)] border border-line-strong bg-raised px-4 py-2 text-xs font-semibold text-ink transition-colors hover:bg-hover"
                >
                  Load hours
                </button>
              </form>
            </SectionCard>
          )}

          <SectionCard
            title={`Weekly booking template · ${clinicianName}`}
            description={canEdit === true
              ? "Choose the open days and the appointment slot duration. Close every day to stop new bookings for this clinician; booked visits stay. Saved hours appear at once in the schedule and in patient booking."
              : "Only a clinic or hospital administrator can change these hours. Ask one of them to update them."}
          >
            <form action={saveClinicAvailability} className="space-y-5">
              <fieldset disabled={canEdit !== true} className="contents">
              <input type="hidden" name="practitionerId" value={practitionerId} />
              <input type="hidden" name="organizationId" value={facility.id} />

              {hasSplitDays && (
                <p className="text-xs text-ink-3">
                  Some days have multiple sessions. Only the first session per day is shown here; additional sessions are preserved.
                </p>
              )}

              <div className="max-w-xs">
                <label className="grid gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-3">
                  <span>Slot duration (minutes)</span>
                  <select name="slot_minutes" defaultValue={String(defaultSlotMinutes)} className={INPUT_CLASS}>
                    {SLOT_OPTIONS.map((mins) => (
                      <option key={mins} value={String(mins)}>
                        {mins} minutes
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="divide-y divide-line rounded-[var(--radius-sm)] border border-line bg-surface/40">
                <div className="hidden grid-cols-[minmax(0,1fr)_88px_minmax(0,1fr)_minmax(0,1fr)] items-center gap-3 px-3.5 py-2 text-xs font-medium text-ink-3 sm:grid">
                  <span>Day</span>
                  <span>Open</span>
                  <span>From</span>
                  <span>To</span>
                </div>
                {WEEKDAYS.map((name, weekday) => {
                  const row = firstForDay(weekday);
                  return (
                    <div
                      key={name}
                      className="grid gap-3 px-3.5 py-3 sm:grid-cols-[minmax(0,1fr)_88px_minmax(0,1fr)_minmax(0,1fr)] sm:items-center"
                    >
                      <div className="flex items-center justify-between gap-3 sm:contents">
                        <span className="text-sm font-medium text-ink-2">{name}</span>
                        <label className="inline-flex min-h-[32px] cursor-pointer items-center gap-2 text-xs text-ink-3">
                          <input
                            type="checkbox"
                            name={`day_${weekday}_open`}
                            aria-label={`Open on ${name}`}
                            defaultChecked={row?.active ?? false}
                            className="h-4 w-4 accent-[var(--accent-text)]"
                          />
                          <span className="sm:hidden">Open</span>
                          <input type="hidden" name={`day_${weekday}_id`} value={row?.id ?? ""} />
                        </label>
                      </div>
                      <div className="grid grid-cols-2 gap-2.5 sm:contents">
                        <label className="grid min-w-0 gap-1 text-xs text-ink-3">
                          <span className="sm:hidden">From</span>
                          <input
                            type="time"
                            aria-label={`${name} opens`}
                            name={`day_${weekday}_starts`}
                            defaultValue={row?.starts_at_local?.slice(0, 5) ?? "09:00"}
                            className={`${INPUT_CLASS} min-w-0`}
                          />
                        </label>
                        <label className="grid min-w-0 gap-1 text-xs text-ink-3">
                          <span className="sm:hidden">To</span>
                          <input
                            type="time"
                            aria-label={`${name} closes`}
                            name={`day_${weekday}_ends`}
                            defaultValue={row?.ends_at_local?.slice(0, 5) ?? "17:00"}
                            className={`${INPUT_CLASS} min-w-0`}
                          />
                        </label>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="flex justify-end border-t border-line pt-4">
                <SubmitButton className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] bg-accent px-4 py-2 text-sm font-semibold text-accent-fg hover:bg-accent-hover">
                  <Clock className="h-4 w-4" aria-hidden="true" />
                  <span>Save booking hours</span>
                </SubmitButton>
              </div>
              </fieldset>
            </form>
          </SectionCard>
        </>
      )}
    </div>
  );
}
