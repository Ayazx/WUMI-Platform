import Link from "next/link";
import { readSchedulePatient, type SchedulePatient } from "@/lib/schedule-selection";
import { CalendarClock, CalendarX2, Clock, ListOrdered, Search, UserCheck } from "lucide-react";
import { selectedFacilityDetail } from "@/lib/facility-context";
import { readDashboardCapabilities } from "@/lib/dashboard-nav";
import { createServerSupabase } from "@/lib/supabase/server";
import { refusal } from "@/lib/errors";
import { Banner } from "@/components/ui/banner";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { SubmitButton } from "@/components/ui/submit-button";
import { bookAppointment, lookupSchedulePatient } from "./actions";

export const instant = false;

type Slot = {
  start: string;
  end: string;
  start_local: string;
  end_local: string;
  date: string;
  timezone: string;
  slot_minutes: number;
  taken: boolean;
};

const dayIn = (timeZone: string) =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());

function slotDay(slot: Slot, fallback: string, timeZone: string) {
  if (slot.date && /^\d{4}-\d{2}-\d{2}$/.test(slot.date)) return slot.date;
  const start = new Date(slot.start);
  if (!Number.isFinite(start.getTime())) return fallback;
  return new Intl.DateTimeFormat("en-CA", {
    year: "numeric", month: "2-digit", day: "2-digit", timeZone,
  }).format(start);
}

function BookingSlot({ slot, day, patient, clinicianId, clinicianName, facilityName, facilityId }: {
  slot: Slot;
  day: string;
  patient: SchedulePatient;
  clinicianId?: string;
  clinicianName: string;
  facilityName: string;
  facilityId: string;
}) {
  return (
    <details className="min-w-0 rounded-[var(--radius-sm)] border border-line-strong bg-raised">
      <summary className="cursor-pointer rounded-[var(--radius-sm)] px-3 py-2 text-sm font-medium tabular-nums">
        {day} · {slot.start_local}–{slot.end_local}
      </summary>
      <form action={bookAppointment} className="space-y-2 border-t border-line p-3">
        <input type="hidden" name="patientId" value={patient.patient_id} />
        <input type="hidden" name="practitionerId" value={clinicianId} />
        <input type="hidden" name="organizationId" value={facilityId} />
        <input type="hidden" name="start" value={slot.start} />
        <input type="hidden" name="end" value={slot.end} />
        <input type="hidden" name="date" value={day} />
        <p className="break-words text-xs text-ink-2">
          {patient.given_name} {patient.family_name} · {clinicianName} · {facilityName}
        </p>
        <SubmitButton className="w-full rounded-[var(--radius-sm)] bg-accent px-3 py-2 text-sm font-semibold text-accent-fg">
          Book appointment
        </SubmitButton>
      </form>
    </details>
  );
}

const INPUT_CLASS =
  "w-full rounded-[var(--radius-sm)] border border-line-strong bg-surface px-3 py-2 text-sm text-ink placeholder:text-ink-4 transition-colors focus:border-accent-ink font-sans font-normal normal-case tracking-normal";

const LABEL_CLASS =
  "grid gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-3";

export default async function SchedulePage({
  searchParams,
}: {
  searchParams: Promise<{
    date?: string;
    practitioner?: string;
    err?: string;
    booked?: string;
    alts?: string;
    lookup?: string;
    q?: string;
  }>;
}) {
  const sp = await searchParams;

  let alternatives: Slot[] = [];
  if (sp.alts) {
    try {
      const parsed = JSON.parse(sp.alts) as Slot[];
      if (Array.isArray(parsed)) alternatives = parsed.filter((slot) =>
        slot && ["start", "end", "start_local", "end_local"].every((key) =>
          typeof slot[key as keyof Slot] === "string"));
    } catch {
      alternatives = [];
    }
  }
  const supabase = await createServerSupabase();

  const facility = await selectedFacilityDetail(supabase);
  const dental = facility ? (await readDashboardCapabilities(supabase, facility.id))?.dental === true : false;
  // Only this facility's clinicians, named even when they joined by invite (migration 271).
  const { data: clinicianRows, error: practitionersError } = facility
    ? await supabase.rpc("api_list_facility_clinicians", { p_organization_id: facility.id })
    : { data: null, error: null };
  const practitioners = (Array.isArray(clinicianRows) ? clinicianRows : []) as { id: string; label: string }[];
  const practitioner = practitioners.find((p) => p.id === sp.practitioner) ?? practitioners[0];
  const practitionerId = practitioner?.id;
  const clinicianName = practitioner?.label ?? "Selected clinician";
  const date = sp.date ?? dayIn(facility?.timezone ?? "Asia/Karachi");

  const patient = facility ? await readSchedulePatient(supabase, facility.id) : null;

  const { data: slotData, error: slotError } =
    facility && practitionerId
      ? await supabase.rpc("api_get_available_slots", {
          p_practitioner_id: practitionerId,
          p_organization_id: facility.id,
          p_date: date,
        })
      : { data: [] as Slot[], error: null };

  const allSlots = (slotData ?? []) as Slot[];
  const openCount = allSlots.filter((s) => !s.taken).length;
  const bookedCount = allSlots.length - openCount;

  return (
    <div className="space-y-6">
      <PageHeader
        kicker="Front desk"
        title="Book an appointment"
        subtitle={`${facility?.name ?? "No facility"} · ${facility?.timezone ?? "—"}`}
        actions={
          <div className="flex flex-wrap gap-2">
            <Link href="/schedule/availability" className="inline-flex items-center gap-2 rounded-[var(--radius-sm)] border border-line-strong bg-raised px-3.5 py-2 text-xs font-semibold text-ink transition-colors hover:bg-hover">
              <Clock className="h-3.5 w-3.5 text-accent-ink" aria-hidden="true" />
              <span>Clinic hours</span>
            </Link>
            {dental && (
              <Link href="/schedule/dental" className="inline-flex items-center gap-2 rounded-[var(--radius-sm)] border border-line-strong bg-raised px-3.5 py-2 text-xs font-semibold text-ink transition-colors hover:bg-hover">
                <CalendarClock className="h-3.5 w-3.5 text-accent-ink" aria-hidden="true" />
                <span>Dental schedule</span>
              </Link>
            )}
            <Link
              href={`/queue?date=${encodeURIComponent(date)}`}
              className="inline-flex items-center gap-2 rounded-[var(--radius-sm)] border border-line-strong bg-raised px-3.5 py-2 text-xs font-semibold text-ink transition-colors hover:bg-hover"
            >
              <ListOrdered className="h-3.5 w-3.5 text-accent-ink" aria-hidden="true" />
              <span>View waiting room</span>
            </Link>
          </div>
        }
      />

      <SectionCard
        title="Find patient & availability"
        description="Look up a patient by CNIC, App ID or QR card, then pick a date and practitioner."
      >
        <form
          action={lookupSchedulePatient}
          className="grid grid-cols-1 items-end gap-4 sm:grid-cols-2 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1fr)_auto]"
        >
          <label className={LABEL_CLASS}>
            <span>Patient CNIC, App ID or card</span>
            <input
              name="q"
              autoComplete="off"
              defaultValue={sp.q?.slice(0, 80)}
              placeholder="CNIC, WMH- App ID or card"
              className={INPUT_CLASS}
            />
          </label>
          <label className={LABEL_CLASS}>
            <span>Date</span>
            <input
              type="date"
              name="date"
              defaultValue={date}
              className={INPUT_CLASS}
            />
          </label>
          {practitioners && practitioners.length > 1 && (
            <label className={LABEL_CLASS}>
              <span>Practitioner</span>
              <select
                name="practitioner"
                defaultValue={practitionerId}
                className={INPUT_CLASS}
              >
                {practitioners.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
            </label>
          )}
          <SubmitButton className="inline-flex items-center justify-center gap-1.5 rounded-[var(--radius-sm)] bg-accent px-4 py-2 text-sm font-semibold text-accent-fg hover:bg-accent-hover">
            <Search className="h-4 w-4" aria-hidden="true" />
            <span>Find available times</span>
          </SubmitButton>
        </form>
      </SectionCard>

      {(sp.err || practitionersError || slotError) && (
        <Banner tone="warn">
          {refusal(sp.err ?? practitionersError?.message ?? slotError?.message)}
        </Banner>
      )}

      {sp.lookup === "none" && !patient && (
        <Banner tone="warn">No record found for that identifier.</Banner>
      )}

      {patient && (
        <section className="flex flex-wrap items-center justify-between gap-4 rounded-[var(--radius-md)] border border-accent-ink/35 bg-accent-surface px-5 py-4 shadow-[var(--lift-sm)]">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-accent-ink/30 bg-surface text-accent-ink">
              <UserCheck className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <p className="text-sm font-semibold text-ink">
                {patient.given_name} {patient.family_name}
              </p>
              <p className="mt-0.5 font-mono text-xs text-accent-ink">
                {patient.app_id} · {patient.gender} · born {patient.birth_date}
              </p>
              <p className="mt-1.5 text-xs text-ink-3">
                Choose a time, then confirm the appointment below.
              </p>
            </div>
          </div>
          <Link
            href={`/patients/${patient.patient_id}`}
            className="shrink-0 rounded-[var(--radius-sm)] border border-line-strong bg-surface px-3 py-1.5 text-xs font-medium text-ink-2 transition-colors hover:bg-hover hover:text-ink"
          >
            Patient record →
          </Link>
        </section>
      )}

      {alternatives.length > 0 && patient && facility && (
        <section aria-label="Alternative times">
          <SectionCard
            title={`Alternative times · ${alternatives.length}`}
            description="That slot was just taken. Choose another time and confirm your new booking."
            action={
              <span className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-warn/35 bg-warn-surface px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.06em] text-warn">
                <CalendarClock className="h-3 w-3" aria-hidden="true" />
                Other times
              </span>
            }
          >
            <div className="grid items-start gap-2.5 sm:grid-cols-3 xl:grid-cols-4">
              {alternatives.map((s) => (
                <BookingSlot key={s.start} slot={s} day={slotDay(s, date, facility.timezone)}
                  patient={patient} clinicianId={practitionerId} clinicianName={clinicianName}
                  facilityId={facility.id} facilityName={facility.name} />
              ))}
            </div>
          </SectionCard>
        </section>
      )}

      {allSlots.length > 0 && (
        <SectionCard
          title={`Schedule slots · ${openCount} open · ${bookedCount} booked`}
          description={
            patient
              ? `Choose an available time on ${date}, then confirm the appointment. Booked slots are locked.`
              : `Showing ${openCount} open and ${bookedCount} booked windows on ${date}. Look up a patient above to enable booking.`
          }
        >
          <div className="grid items-start gap-2.5 sm:grid-cols-3 xl:grid-cols-4">
            {allSlots.map((s) => {
              const label = `${s.start_local}–${s.end_local}`;
              if (s.taken) {
                return (
                  <div
                    key={s.start}
                    data-slot-status="booked"
                    aria-disabled="true"
                    className="flex cursor-not-allowed items-center justify-between gap-2 rounded-[var(--radius-sm)] border border-warn/35 bg-warn-surface/60 px-3 py-2 text-xs text-ink-3"
                  >
                    <span className="font-mono tabular-nums line-through">{label}</span>
                    <span className="rounded-[var(--radius-sm)] border border-warn/40 bg-surface px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.06em] text-warn">
                      Booked
                    </span>
                  </div>
                );
              }
              return patient && facility ? (
                <BookingSlot key={s.start} slot={s} day={slotDay(s, date, facility.timezone)}
                  patient={patient} clinicianId={practitionerId} clinicianName={clinicianName}
                  facilityId={facility.id} facilityName={facility.name} />
              ) : (
                <span
                  key={s.start}
                  data-slot-status="available"
                  className="flex cursor-not-allowed items-center justify-center gap-1.5 rounded-[var(--radius-sm)] border border-dashed border-line bg-sunken/50 px-2.5 py-2.5 text-center font-mono text-xs tabular-nums text-ink-4"
                >
                  <Clock className="h-3.5 w-3.5 shrink-0 opacity-60" aria-hidden="true" />
                  <span>{label}</span>
                </span>
              );
            })}
          </div>
        </SectionCard>
      )}

      {allSlots.length === 0 && !slotError && !practitionersError && (
        <SectionCard>
          <EmptyState
            icon={<CalendarX2 className="h-5 w-5" aria-hidden="true" />}
            title={facility ? `No published availability for ${date}` : "Choose a facility to see available times"}
            description="Choose another date or clinician, or publish weekly clinic hours under Clinic hours."
          />
        </SectionCard>
      )}
    </div>
  );
}
