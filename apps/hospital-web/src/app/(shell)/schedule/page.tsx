import Link from "next/link";
import { cookies } from "next/headers";
import { CalendarClock, CalendarX2, Clock, ListOrdered, Search, UserCheck } from "lucide-react";
import { selectedFacilityDetail } from "@/lib/facility-context";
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

type SchedulePatient = {
  patient_id: string;
  app_id: string;
  given_name: string;
  family_name: string;
  gender: string;
  birth_date: string;
};

const dayIn = (timeZone: string) =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());

const INPUT_CLASS =
  "w-full rounded-[var(--radius-sm)] border border-line-strong bg-surface px-3 py-2 text-sm text-ink placeholder:text-ink-4 transition-colors focus:border-accent-ink";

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
  }>;
}) {
  const sp = await searchParams;

  let alternatives: Slot[] = [];
  if (sp.alts) {
    try {
      const parsed = JSON.parse(sp.alts) as Slot[];
      if (Array.isArray(parsed)) alternatives = parsed;
    } catch {
      alternatives = [];
    }
  }
  const supabase = await createServerSupabase();

  const [facility, { data: practitioners, error: practitionersError }] = await Promise.all([
    selectedFacilityDetail(supabase),
    supabase.from("practitioners").select("id, given_name, family_name").eq("active", true),
  ]);
  const practitionerId = sp.practitioner ?? (practitioners?.[0]?.id as string | undefined);
  const date = sp.date ?? dayIn(facility?.timezone ?? "Asia/Karachi");

  let patient: SchedulePatient | null = null;
  const rawPatient = (await cookies()).get("wumi_schedule_patient")?.value;
  if (rawPatient) {
    try {
      const parsed = JSON.parse(rawPatient) as SchedulePatient;
      if (parsed?.patient_id) patient = parsed;
    } catch {
      patient = null;
    }
  }

  const { data: slotData, error: slotError } =
    facility && practitionerId
      ? await supabase.rpc("api_get_available_slots", {
          p_practitioner_id: practitionerId,
          p_organization_id: facility.id,
          p_date: date,
        })
      : { data: [] as Slot[], error: null };

  const slots = ((slotData ?? []) as Slot[]).filter((s) => !s.taken);

  return (
    <div className="space-y-6">
      <PageHeader
        kicker="Front desk"
        title="Schedule"
        subtitle={`${facility?.name ?? "No facility"} · ${facility?.timezone ?? "—"} · ${slots.length} open slot${slots.length === 1 ? "" : "s"}`}
        actions={
          <Link
            href="/queue"
            className="inline-flex items-center gap-2 rounded-[var(--radius-sm)] border border-line-strong bg-raised px-3.5 py-2 text-xs font-semibold text-ink transition-colors hover:bg-hover"
          >
            <ListOrdered className="h-3.5 w-3.5 text-accent-ink" aria-hidden="true" />
            <span>View queue →</span>
          </Link>
        }
      />

      <SectionCard
        title="Find patient & availability"
        description="Look up a patient by CNIC or QR card, then pick a date and practitioner."
      >
        <form
          action={lookupSchedulePatient}
          className="grid grid-cols-1 items-end gap-4 sm:grid-cols-2 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1fr)_auto]"
        >
          <label className={LABEL_CLASS}>
            <span>Patient CNIC or card</span>
            <input
              name="q"
              autoComplete="off"
              placeholder="CNIC 35201-1222333-4 or card token"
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
                    {p.given_name} {p.family_name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <SubmitButton className="inline-flex items-center justify-center gap-1.5 rounded-[var(--radius-sm)] bg-accent px-4 py-2 text-sm font-semibold text-accent-fg hover:bg-accent-hover">
            <Search className="h-4 w-4" aria-hidden="true" />
            <span>Find</span>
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
                Pick an open slot below to book this patient.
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
            description="That slot was just taken. Select one of these open alternatives to book immediately."
            action={
              <span className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-warn/35 bg-warn-surface px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.06em] text-warn">
                <CalendarClock className="h-3 w-3" aria-hidden="true" />
                Recovery slots
              </span>
            }
          >
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
              {alternatives.map((s) => (
                <form key={s.start} action={bookAppointment}>
                  <input type="hidden" name="patientId" value={patient.patient_id} />
                  <input type="hidden" name="practitionerId" value={practitionerId} />
                  <input type="hidden" name="organizationId" value={facility.id} />
                  <input type="hidden" name="start" value={s.start} />
                  <input type="hidden" name="end" value={s.end} />
                  <input type="hidden" name="date" value={date} />
                  <SubmitButton className="flex w-full items-center justify-center gap-1.5 rounded-[var(--radius-sm)] border border-accent-ink/40 bg-accent-surface px-2.5 py-2.5 font-mono text-xs font-semibold tabular-nums text-accent-ink hover:border-accent-ink hover:bg-accent hover:text-accent-fg">
                    <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>{s.start_local}–{s.end_local}</span>
                  </SubmitButton>
                </form>
              ))}
            </div>
          </SectionCard>
        </section>
      )}

      {slots.length > 0 && (
        <SectionCard
          title={`Open slots · ${slots.length}`}
          description={
            patient
              ? `Click any available slot on ${date} to book ${patient.given_name} ${patient.family_name}.`
              : `Showing available windows on ${date}. Look up a patient above to enable booking.`
          }
        >
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
            {slots.map((s) => {
              const label = `${s.start_local}–${s.end_local}`;
              return patient && facility ? (
                <form key={s.start} action={bookAppointment}>
                  <input type="hidden" name="patientId" value={patient.patient_id} />
                  <input type="hidden" name="practitionerId" value={practitionerId} />
                  <input type="hidden" name="organizationId" value={facility.id} />
                  <input type="hidden" name="start" value={s.start} />
                  <input type="hidden" name="end" value={s.end} />
                  <input type="hidden" name="date" value={date} />
                  <SubmitButton className="flex w-full items-center justify-center gap-1.5 rounded-[var(--radius-sm)] border border-line-strong bg-surface px-2.5 py-2.5 font-mono text-xs font-medium tabular-nums text-ink hover:border-accent-ink hover:bg-accent-surface hover:text-accent-ink">
                    <Clock className="h-3.5 w-3.5 shrink-0 text-ink-3" aria-hidden="true" />
                    <span>{label}</span>
                  </SubmitButton>
                </form>
              ) : (
                <span
                  key={s.start}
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

      {slots.length === 0 && !slotError && (
        <SectionCard>
          <EmptyState
            icon={<CalendarX2 className="h-5 w-5" aria-hidden="true" />}
            title={`No published availability for ${date}`}
            description="Clinics publish windows per weekday; pick a day the practitioner works."
          />
        </SectionCard>
      )}
    </div>
  );
}
