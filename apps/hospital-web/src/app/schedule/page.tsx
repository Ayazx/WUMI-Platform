import { createServerSupabase } from "@/lib/supabase/server";
import { Nav } from "@/components/nav";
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
  }>;
}) {
  const sp = await searchParams;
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
    <main className="min-h-screen bg-slate-950 p-8 text-slate-100">
      <Nav />

      <h1 className="mb-1 text-2xl font-semibold">Schedule</h1>
      <p className="mb-6 text-sm text-slate-400">
        {facility?.name ?? "No facility"} · {facility?.timezone ?? "—"} ·{" "}
        {slots.length} open slot{slots.length === 1 ? "" : "s"}
      </p>

      <form className="mb-8 flex flex-wrap items-end gap-3" method="get">
        <label className="grid gap-1 text-xs uppercase tracking-wide text-slate-500">
          Patient CNIC or card
          <input
            name="q"
            defaultValue={q}
            placeholder="CNIC 35201-1222333-4 or card token"
            className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100"
          />
        </label>
        <label className="grid gap-1 text-xs uppercase tracking-wide text-slate-500">
          Date
          <input
            type="date"
            name="date"
            defaultValue={date}
            className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100"
          />
        </label>
        {practitioners && practitioners.length > 1 && (
          <label className="grid gap-1 text-xs uppercase tracking-wide text-slate-500">
            Practitioner
            <select
              name="practitioner"
              defaultValue={practitionerId}
              className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100"
            >
              {practitioners.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.given_name} {p.family_name}
                </option>
              ))}
            </select>
          </label>
        )}
        <button className="rounded-lg bg-teal-600 px-4 py-2 text-sm font-semibold">
          Find
        </button>
      </form>

      {(sp.err || lookupError || slotError) && (
        <p className="mb-6 rounded-lg border border-amber-900 bg-amber-950/40 px-3 py-2 text-sm text-amber-300">
          {sp.err ?? lookupError?.message ?? slotError?.message}
        </p>
      )}

      {q && !patient && (
        <p className="mb-6 rounded-lg border border-amber-900 bg-amber-950/40 px-3 py-2 text-sm text-amber-300">
          No record found for that identifier.
        </p>
      )}

      {patient && (
        <section className="mb-8 rounded-xl border border-teal-800 bg-teal-950/30 p-4">
          <p className="text-sm font-semibold text-teal-200">
            {patient.given_name} {patient.family_name}
          </p>
          <p className="mt-0.5 text-xs text-teal-400/80">
            {patient.app_id} · {patient.gender} · born {patient.birth_date}
          </p>
          <p className="mt-2 text-xs text-slate-400">
            Pick an open slot below to book this patient.
          </p>
        </section>
      )}

      {slots.length > 0 && (
        <section className="mb-6">
          <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-slate-400">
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
                  <button className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2 py-2 text-sm tabular-nums hover:border-teal-500 hover:text-teal-300">
                    {label}
                  </button>
                </form>
              ) : (
                <span
                  key={s.start}
                  className="cursor-not-allowed rounded-lg border border-dashed border-slate-800 px-2 py-2 text-center text-sm text-slate-600 tabular-nums"
                >
                  {label}
                </span>
              );
            })}
          </div>
        </section>
      )}

      {slots.length === 0 && !slotError && (
        <p className="text-sm text-slate-500">
          No published availability for {date}. Clinics publish windows per weekday;
          pick a day the practitioner works.
        </p>
      )}
    </main>
  );
}
