import { cookies } from "next/headers";
import { selectedFacilityDetail } from "@/lib/facility-context";
import { createServerSupabase } from "@/lib/supabase/server";
import { refusal } from "@/lib/errors";
import { Banner } from "@/components/ui/banner";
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
    <div>
      <h1 className="mb-1 text-2xl font-semibold">Schedule</h1>
      <p className="mb-6 text-sm text-ink-3">
        {facility?.name ?? "No facility"} · {facility?.timezone ?? "—"} ·{" "}
        {slots.length} open slot{slots.length === 1 ? "" : "s"}
      </p>

      <form action={lookupSchedulePatient} className="mb-8 flex flex-wrap items-end gap-3">
        <label className="grid gap-1 text-xs uppercase tracking-wide text-ink-4">
          Patient CNIC or card
          <input
            name="q"
            autoComplete="off"
            placeholder="CNIC 35201-1222333-4 or card token"
            className="rounded-lg border border-line-strong bg-raised px-3 py-2 text-sm text-ink"
          />
        </label>
        <label className="grid gap-1 text-xs uppercase tracking-wide text-ink-4">
          Date
          <input
            type="date"
            name="date"
            defaultValue={date}
            className="rounded-lg border border-line-strong bg-raised px-3 py-2 text-sm text-ink"
          />
        </label>
        {practitioners && practitioners.length > 1 && (
          <label className="grid gap-1 text-xs uppercase tracking-wide text-ink-4">
            Practitioner
            <select
              name="practitioner"
              defaultValue={practitionerId}
              className="rounded-lg border border-line-strong bg-raised px-3 py-2 text-sm text-ink"
            >
              {practitioners.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.given_name} {p.family_name}
                </option>
              ))}
            </select>
          </label>
        )}
        <SubmitButton className="rounded-lg bg-accent px-4 py-2 text-sm font-semibold">
          Find
        </SubmitButton>
      </form>

      {(sp.err || practitionersError || slotError) && (
        <Banner tone="warn">
          {refusal(sp.err ?? practitionersError?.message ?? slotError?.message)}
        </Banner>
      )}

      {sp.lookup === "none" && !patient && (
        <Banner tone="warn">No record found for that identifier.</Banner>
      )}

      {patient && (
        <section className="mb-8 rounded-xl border border-accent/40 bg-accent-surface/30 p-4">
          <p className="text-sm font-semibold text-accent-ink">
            {patient.given_name} {patient.family_name}
          </p>
          <p className="mt-0.5 text-xs text-accent-ink/80">
            {patient.app_id} · {patient.gender} · born {patient.birth_date}
          </p>
          <p className="mt-2 text-xs text-ink-3">
            Pick an open slot below to book this patient.
          </p>
        </section>
      )}

      {slots.length > 0 && (
        <section className="mb-6">
          <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-ink-3">
            Open slots · {slots.length}
          </h2>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-6">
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
                  <SubmitButton className="w-full rounded-lg border border-line-strong bg-raised px-2 py-2 text-sm tabular-nums hover:border-accent hover:text-accent-ink">
                    {label}
                  </SubmitButton>
                </form>
              ) : (
                <span
                  key={s.start}
                  className="cursor-not-allowed rounded-lg border border-dashed border-line px-2 py-2 text-center text-sm text-ink-4 tabular-nums"
                >
                  {label}
                </span>
              );
            })}
          </div>
        </section>
      )}

      {alternatives.length > 0 && patient && facility && (
        <section className="mb-6" aria-label="Alternative times">
          <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-ink-3">
            Alternative times · {alternatives.length}
          </h2>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-6">
            {alternatives.map((s) => (
              <form key={s.start} action={bookAppointment}>
                <input type="hidden" name="patientId" value={patient.patient_id} />
                <input type="hidden" name="practitionerId" value={practitionerId} />
                <input type="hidden" name="organizationId" value={facility.id} />
                <input type="hidden" name="start" value={s.start} />
                <input type="hidden" name="end" value={s.end} />
                <input type="hidden" name="date" value={date} />
                <SubmitButton className="w-full rounded-lg border border-accent/40 bg-accent-surface/30 px-2 py-2 text-sm tabular-nums hover:border-accent hover:text-accent-ink">
                  {s.start_local}–{s.end_local}
                </SubmitButton>
              </form>
            ))}
          </div>
        </section>
      )}

      {slots.length === 0 && !slotError && (
        <p className="text-sm text-ink-4">
          No published availability for {date}. Clinics publish windows per weekday;
          pick a day the practitioner works.
        </p>
      )}
    </div>
  );
}
