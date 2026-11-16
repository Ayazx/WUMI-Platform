import { createServerSupabase } from "@/lib/supabase/server";
import { Nav } from "@/components/nav";
import { refusal } from "@/lib/errors";
import { SubmitButton } from "@/components/ui/submit-button";
import { bookAppointment } from "./actions";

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

export default async function SchedulePage({
  searchParams,
}: {
  searchParams: Promise<{
    date?: string;
    q?: string;
    practitioner?: string;
    err?: string;
    booked?: string;
    alts?: string;
  }>;
}) {
  const sp = await searchParams;

  // The recovery payload from a slot_taken refusal. The server action only carries the
  // four fields a booking form needs; the RPC remains the authority for the retry.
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

  const [{ data: facilities }, { data: practitioners }] = await Promise.all([
    supabase.from("facilities").select("id, name, timezone").limit(1),
    supabase.from("practitioners").select("id, given_name, family_name").eq("active", true),
  ]);

  const facility = facilities?.[0] as
    | { id: string; name: string; timezone: string }
    | undefined;
  const practitionerId = sp.practitioner ?? (practitioners?.[0]?.id as string | undefined);
  const date = sp.date ?? dayIn(facility?.timezone ?? "Asia/Karachi");
  const q = (sp.q ?? "").trim();
  const digits = q.replace(/\D/g, "");

  // api_lookup_patient takes exactly one identifier: a 13-digit CNIC, or a scanned
  // card's opaque token. The WMH- health-card number is a record id, not a card token.
  const { data: found, error: lookupError } = q
    ? await supabase.rpc("api_lookup_patient", {
        p_cnic: digits.length === 13 ? digits : null,
        p_card_token: digits.length === 13 ? null : q,
      })
    : { data: null, error: null };

  const patient =
    (found as { found?: boolean; patient_id?: string })?.found &&
    (found as { patient_id?: string }).patient_id
      ? (found as Record<string, string>)
      : null;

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
    <main className="min-h-screen bg-surface p-8 text-ink">
      <Nav />

      <h1 className="mb-1 text-2xl font-semibold">Schedule</h1>
      <p className="mb-6 text-sm text-ink-3">
        {facility?.name ?? "No facility"} · {facility?.timezone ?? "—"} ·{" "}
        {slots.length} open slot{slots.length === 1 ? "" : "s"}
      </p>

      <form className="mb-8 flex flex-wrap items-end gap-3" method="get">
        <label className="grid gap-1 text-xs uppercase tracking-wide text-ink-4">
          Patient CNIC or card
          <input
            name="q"
            defaultValue={q}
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

      {(sp.err || lookupError || slotError) && (
        <p className="mb-6 rounded-lg border border-warn/40 bg-warn-surface/40 px-3 py-2 text-sm text-warn">
          {refusal(sp.err ?? lookupError?.message ?? slotError?.message)}
        </p>
      )}

      {q && !patient && (
        <p className="mb-6 rounded-lg border border-warn/40 bg-warn-surface/40 px-3 py-2 text-sm text-warn">
          No record found for that identifier.
        </p>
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
                <input type="hidden" name="q" value={q} />
                  <input type="hidden" name="q" value={q} />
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
                <input type="hidden" name="q" value={q} />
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
    </main>
  );
}
