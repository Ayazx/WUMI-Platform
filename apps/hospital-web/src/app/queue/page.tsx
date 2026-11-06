import Link from "next/link";
import { createServerSupabase } from "@/lib/supabase/server";
import { Nav } from "@/components/nav";
import { arriveAppointment, cancelAppointment, markNoShow } from "./actions";
import { billAppointment } from "@/app/billing/actions";

export const instant = false;

type Appointment = {
  id: string;
  status: string;
  patient_id: string;
  start_time: string | null;
  end_time: string | null;
  start_time_local: string | null;
  end_time_local: string | null;
  description: string | null;
  is_overbook: boolean;
  practitioner_id: string;
};

const localTime = (iso: string | null) =>
  iso ? iso.slice(11, 16) : "—";

export default async function QueuePage({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string; err?: string }>;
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
  const people = (practitioners ?? []) as {
    id: string;
    given_name: string;
    family_name: string;
  }[];

  // Reception's day board: every practitioner's book for the facility-local "today",
  // merged here because api_get_provider_schedule is per-provider (and defaults `from`
  // to the facility's own local day start, which is the day reception means).
  const schedules = await Promise.all(
    people.map((p) =>
      supabase
        .rpc("api_get_provider_schedule", {
          p_practitioner_id: p.id,
          p_organization_id: facility?.id ?? "",
        })
        .then(({ data }) => data),
    ),
  );

  const rows = new Map<string, Appointment>();
  for (const schedule of schedules) {
    const list = (schedule as { appointments?: Appointment[] } | null)?.appointments ?? [];
    for (const a of list) rows.set(a.id, a);
  }
  const appointments = [...rows.values()].sort((a, b) =>
    (a.start_time ?? "") < (b.start_time ?? "") ? -1 : 1,
  );

  const ids = appointments.map((a) => a.id);
  const { data: labels } = ids.length
    ? await supabase.rpc("api_get_appointment_patient_labels", { p_appointment_ids: ids })
    : { data: {} };
  const labelFor = (id: string) =>
    (labels as Record<string, { patient_label?: string }> | null)?.[id]?.patient_label ?? "—";

  const who = (id: string) =>
    people.find((p) => p.id === id)?.family_name ?? "Provider";

  const waiting = appointments.filter((a) => a.status === "arrived").length;
  const booked = appointments.filter((a) => a.status === "booked").length;

  return (
    <main className="min-h-screen bg-slate-950 p-8 text-slate-100">
      <Nav />

      <div className="mb-6 flex items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Front desk queue</h1>
          <p className="mt-1 text-sm text-slate-400">
            {facility?.name ?? "No facility"} · {facility?.timezone ?? "—"}
          </p>
        </div>
        <Link
          href="/schedule"
          className="rounded-lg border border-slate-700 px-3 py-2 text-sm text-slate-300 hover:bg-slate-800"
        >
          Book a visit →
        </Link>
      </div>

      {sp.ok && (
        <p className="mb-5 rounded-lg border border-teal-900 bg-teal-950/40 px-3 py-2 text-sm text-teal-300">
          {sp.ok === "booked" ? "Appointment booked." : "Updated."}
        </p>
      )}
      {sp.err && (
        <p className="mb-5 rounded-lg border border-amber-900 bg-amber-950/40 px-3 py-2 text-sm text-amber-300">
          {sp.err}
        </p>
      )}

      <section className="mb-8 grid gap-4 sm:grid-cols-3">
        {[
          ["in the waiting room", waiting],
          ["still expected", booked],
          ["on the board", appointments.length],
        ].map(([label, value]) => (
          <div key={String(label)} className="rounded-xl border border-slate-800 bg-slate-900 p-5">
            <p className="text-3xl font-semibold tabular-nums">{value}</p>
            <p className="mt-1 text-xs uppercase tracking-wide text-slate-500">{label}</p>
          </div>
        ))}
      </section>

      <div className="overflow-x-auto rounded-xl border border-slate-800">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-900 text-xs uppercase tracking-wide text-slate-500">
            <tr>
              {["Local", "Patient", "Provider", "Status", "Visit", "Actions"].map((h) => (
                <th key={h} className="px-3 py-2 font-medium">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {appointments.map((a) => {
              const open = a.status === "booked";
              const arrived = a.status === "arrived";
              return (
                <tr key={a.id} className="border-t border-slate-800 align-top">
                  <td className="px-3 py-2 tabular-nums text-slate-200">
                    {localTime(a.start_time_local ?? a.start_time)}
                  </td>
                  <td className="px-3 py-2">
                    <Link
                      href={`/patients/${a.patient_id}`}
                      className="text-teal-400 underline-offset-2 hover:underline"
                    >
                      {labelFor(a.id)}
                    </Link>
                    {a.is_overbook && (
                      <span className="ml-2 rounded bg-amber-950 px-1.5 py-0.5 text-[10px] uppercase text-amber-400">
                        overbook
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-2 text-slate-300">{who(a.practitioner_id)}</td>
                  <td className="px-3 py-2 uppercase text-xs tracking-wide text-slate-400">
                    {a.status}
                  </td>
                  <td className="px-3 py-2 text-slate-400">{a.description ?? "—"}</td>
                  <td className="px-3 py-2">
                    <div className="flex flex-wrap gap-2">
                      {open && (
                        <>
                          <form action={arriveAppointment}>
                            <input type="hidden" name="appointmentId" value={a.id} />
                            <button className="rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-semibold">
                              Arrive
                            </button>
                          </form>
                          <form action={markNoShow}>
                            <input type="hidden" name="appointmentId" value={a.id} />
                            <button className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-300 hover:bg-slate-800">
                              No-show
                            </button>
                          </form>
                        </>
                      )}
                      {(open || arrived) && (
                        <form action={cancelAppointment}>
                          <input type="hidden" name="appointmentId" value={a.id} />
                          <button className="rounded-lg px-3 py-1.5 text-xs text-slate-500 hover:text-amber-400">
                            Cancel
                          </button>
                        </form>
                      )}
                      {arrived && (
                        <span className="px-1 py-1.5 text-xs text-teal-400">
                          in waiting room
                        </span>
                      )}
                      {(arrived || a.status === "fulfilled") && (
                        <form action={billAppointment}>
                          <input type="hidden" name="appointmentId" value={a.id} />
                          <input type="hidden" name="patientId" value={a.patient_id} />
                          <button className="rounded-lg border border-teal-800 px-3 py-1.5 text-xs font-semibold text-teal-300 hover:bg-teal-950">
                            Bill
                          </button>
                        </form>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
            {appointments.length === 0 && (
              <tr className="border-t border-slate-800">
                <td colSpan={6} className="px-3 py-6 text-sm text-slate-500">
                  Nothing on the board for this day.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </main>
  );
}
