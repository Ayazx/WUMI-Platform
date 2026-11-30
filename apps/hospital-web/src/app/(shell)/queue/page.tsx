import Link from "next/link";
import { selectedFacilityDetail } from "@/lib/facility-context";
import { createServerSupabase } from "@/lib/supabase/server";
import { Banner } from "@/components/ui/banner";
import { StatusBadge } from "@/components/ui/status-badge";
import { SubmitButton } from "@/components/ui/submit-button";
import { refusal } from "@/lib/errors";
import { arriveAppointment, cancelAppointment, markNoShow } from "./actions";
import { billAppointment } from "../billing/actions";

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

  const [facility, { data: practitioners, error: practitionersError }] = await Promise.all([
    selectedFacilityDetail(supabase),
    supabase.from("practitioners").select("id, given_name, family_name").eq("active", true),
  ]);
  const people = (practitioners ?? []) as {
    id: string;
    given_name: string;
    family_name: string;
  }[];

  // Reception's day board: every practitioner's book for the facility-local "today",
  // merged here because api_get_provider_schedule is per-provider (and defaults `from`
  // to the facility's own local day start, which is the day reception means).
  const schedules = facility
    ? await Promise.all(
        people.map((p) =>
          supabase
            .rpc("api_get_provider_schedule", {
              p_practitioner_id: p.id,
              p_organization_id: facility.id,
            })
            .then(({ data, error }) => ({ data, error })),
        ),
      )
    : [];

  const scheduleError = schedules.find((s) => s.error)?.error ?? null;
  const rows = new Map<string, Appointment>();
  for (const schedule of schedules) {
    const list = (schedule.data as { appointments?: Appointment[] } | null)?.appointments ?? [];
    for (const a of list) rows.set(a.id, a);
  }
  const appointments = [...rows.values()].sort((a, b) =>
    (a.start_time ?? "") < (b.start_time ?? "") ? -1 : 1,
  );

  const ids = appointments.map((a) => a.id);
  const { data: labels, error: labelsError } = ids.length
    ? await supabase.rpc("api_get_appointment_patient_labels", { p_appointment_ids: ids })
    : { data: {}, error: null };
  const labelFor = (id: string) =>
    (labels as Record<string, { patient_label?: string }> | null)?.[id]?.patient_label ?? "—";

  const who = (id: string) =>
    people.find((p) => p.id === id)?.family_name ?? "Provider";

  const waiting = appointments.filter((a) => a.status === "arrived").length;
  const booked = appointments.filter((a) => a.status === "booked").length;

  return (
    <div>

      <div className="mb-6 flex items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Front desk queue</h1>
          <p className="mt-1 text-sm text-ink-3">
            {facility?.name ?? "No facility"} · {facility?.timezone ?? "—"}
          </p>
        </div>
        <Link
          href="/schedule"
          className="rounded-[var(--radius-sm)] border border-line-strong px-3 py-2 text-sm text-ink-2 hover:bg-raised"
        >
          Book a visit →
        </Link>
      </div>

      {sp.ok && <Banner>{sp.ok === "booked" ? "Appointment booked." : "Updated."}</Banner>}
      {sp.err && <Banner tone="warn">{refusal(sp.err)}</Banner>}
      {(practitionersError || scheduleError || labelsError) && (
        <Banner tone="danger">
          {refusal(practitionersError?.message ?? scheduleError?.message ?? labelsError?.message)}
        </Banner>
      )}

      <section className="mb-8 grid gap-4 sm:grid-cols-3">
        {[
          ["in the waiting room", waiting],
          ["still expected", booked],
          ["on the board", appointments.length],
        ].map(([label, value]) => (
          <div key={String(label)} className="rounded-[var(--radius-md)] border border-line bg-raised p-5">
            <p className="text-3xl font-semibold tabular-nums">{value}</p>
            <p className="mt-1 text-xs uppercase tracking-wide text-ink-4">{label}</p>
          </div>
        ))}
      </section>

      <div className="overflow-x-auto rounded-[var(--radius-md)] border border-line">
        <table className="w-full text-left text-sm">
          <thead className="bg-raised text-xs uppercase tracking-wide text-ink-4">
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
                <tr key={a.id} className="border-t border-line align-top">
                  <td className="px-3 py-2 tabular-nums text-ink-2">
                    {localTime(a.start_time_local ?? a.start_time)}
                  </td>
                  <td className="px-3 py-2">
                    <Link
                      href={`/patients/${a.patient_id}`}
                      className="text-accent-ink underline-offset-2 hover:underline"
                    >
                      {labelFor(a.id)}
                    </Link>
                    {a.is_overbook && (
                      <span className="ms-2 rounded border border-warn/40 bg-warn-surface px-1.5 py-0.5 text-[10px] uppercase text-warn">
                        overbook
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-2 text-ink-2">{who(a.practitioner_id)}</td>
                  <td className="px-3 py-2">
                    <StatusBadge status={a.status} />
                  </td>
                  <td className="px-3 py-2 text-ink-3">{a.description ?? "—"}</td>
                  <td className="px-3 py-2">
                    <div className="flex flex-wrap gap-2">
                      {open && (
                        <>
                          <form action={arriveAppointment}>
                            <input type="hidden" name="appointmentId" value={a.id} />
                            <SubmitButton className="rounded-[var(--radius-sm)] bg-accent px-2.5 py-1 text-xs font-medium text-ink hover:bg-accent-hover">
                              Arrive
                            </SubmitButton>
                          </form>
                          <form action={markNoShow}>
                            <input type="hidden" name="appointmentId" value={a.id} />
                            <SubmitButton className="rounded-[var(--radius-sm)] border border-line-strong px-2.5 py-1 text-xs text-ink-2 hover:bg-raised">
                              No-show
                            </SubmitButton>
                          </form>
                        </>
                      )}
                      {(open || arrived) && (
                        <form action={cancelAppointment}>
                          <input type="hidden" name="appointmentId" value={a.id} />
                          <SubmitButton className="rounded-[var(--radius-sm)] px-2.5 py-1 text-xs text-ink-3 hover:bg-raised hover:text-ink">
                            Cancel
                          </SubmitButton>
                        </form>
                      )}
                      {(arrived || a.status === "fulfilled") && (
                        <form action={billAppointment}>
                          <input type="hidden" name="appointmentId" value={a.id} />
                          <input type="hidden" name="patientId" value={a.patient_id} />
                          <SubmitButton className="rounded-[var(--radius-sm)] border border-line-strong px-2.5 py-1 text-xs text-ink-2 hover:bg-raised">
                            Bill
                          </SubmitButton>
                        </form>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
            {appointments.length === 0 && (
              <tr className="border-t border-line">
                <td colSpan={6} className="px-3 py-6 text-sm text-ink-4">
                  Nothing scheduled for this day yet. Book a visit to add the first patient.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
