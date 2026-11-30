import Link from "next/link";
import { CalendarPlus, Clock } from "lucide-react";
import { selectedFacilityDetail } from "@/lib/facility-context";
import { createServerSupabase } from "@/lib/supabase/server";
import { Banner } from "@/components/ui/banner";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { StatGrid } from "@/components/ui/stat-card";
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

function isoDateInZone(date: Date, timeZone?: string | null): string {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: timeZone || "UTC",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(date);
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

export default async function QueuePage({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string; err?: string; date?: string }>;
}) {
  const sp = await searchParams;
  const selectedDate = sp.date && /^\d{4}-\d{2}-\d{2}$/.test(sp.date) ? sp.date : null;
  const dateRangeArgs = selectedDate
    ? {
        p_from: new Date(Date.parse(`${selectedDate}T00:00:00Z`) - 14 * 3600 * 1000).toISOString(),
        p_to: new Date(Date.parse(`${selectedDate}T00:00:00Z`) + 38 * 3600 * 1000).toISOString(),
      }
    : {};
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

  // Reception's day board: every practitioner's book for the facility-local day,
  // merged here because api_get_provider_schedule is per-provider (and defaults `from`
  // to the facility's own local day start, which is the day reception means).
  const schedules = facility
    ? await Promise.all(
        people.map((p) =>
          supabase
            .rpc("api_get_provider_schedule", {
              p_practitioner_id: p.id,
              p_organization_id: facility.id,
              ...dateRangeArgs,
            })
            .then(({ data, error }) => ({ data, error })),
        ),
      )
    : [];

  const scheduleError = schedules.find((s) => s.error)?.error ?? null;
  const rows = new Map<string, Appointment>();
  for (const schedule of schedules) {
    const list = (schedule.data as { appointments?: Appointment[] } | null)?.appointments ?? [];
    for (const a of list) {
      if (selectedDate && a.start_time_local && !a.start_time_local.startsWith(selectedDate)) {
        continue;
      }
      rows.set(a.id, a);
    }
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
  const completed = appointments.filter((a) => a.status === "fulfilled").length;

  const now = new Date();
  const today = isoDateInZone(now, facility?.timezone);
  const tomorrow = isoDateInZone(
    new Date(now.getTime() + 24 * 60 * 60 * 1000),
    facility?.timezone,
  );
  const activeDate = selectedDate ?? today;
  const isToday = !selectedDate || selectedDate === today;
  const isTomorrow = selectedDate === tomorrow;

  return (
    <div>
      <PageHeader
        kicker="Front desk"
        title="Front desk queue"
        subtitle={`${facility?.name ?? "No facility"} · ${facility?.timezone ?? "—"}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <div
              className="flex flex-wrap items-center gap-1.5 rounded-[var(--radius-sm)] border border-line bg-raised p-1 shadow-[var(--lift-sm)]"
              role="group"
              aria-label="Queue date navigation"
            >
              <Link
                href="/queue"
                aria-current={isToday ? "page" : undefined}
                className={`rounded-[var(--radius-sm)] px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  isToday
                    ? "bg-accent-surface text-accent-ink"
                    : "text-ink-2 hover:bg-hover hover:text-ink"
                }`}
              >
                Today
              </Link>
              <Link
                href={`/queue?date=${tomorrow}`}
                aria-current={isTomorrow ? "page" : undefined}
                className={`rounded-[var(--radius-sm)] px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  isTomorrow
                    ? "bg-accent-surface text-accent-ink"
                    : "text-ink-2 hover:bg-hover hover:text-ink"
                }`}
              >
                Tomorrow
              </Link>
              <form
                action="/queue"
                method="get"
                className="flex items-center gap-1.5 pl-1"
              >
                <input
                  type="date"
                  name="date"
                  defaultValue={activeDate}
                  aria-label="Queue date"
                  className="rounded-[var(--radius-sm)] border border-line-strong bg-sunken px-2 py-1 font-mono text-xs text-ink outline-none focus:border-accent-ink"
                />
                <button
                  type="submit"
                  className="rounded-[var(--radius-sm)] border border-line-strong bg-sunken px-2.5 py-1 text-xs font-medium text-ink-2 transition-colors hover:bg-hover hover:text-ink"
                >
                  View
                </button>
              </form>
            </div>
            <Link
              href="/schedule"
              className="inline-flex items-center gap-2 rounded-[var(--radius-sm)] bg-accent px-3.5 py-2 text-xs font-semibold text-accent-fg transition-colors hover:bg-accent-hover"
            >
              <CalendarPlus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Book a visit →</span>
            </Link>
          </div>
        }
      />

      {sp.ok && <Banner>{sp.ok === "booked" ? "Appointment booked." : "Updated."}</Banner>}
      {sp.err && <Banner tone="warn">{refusal(sp.err)}</Banner>}
      {(practitionersError || scheduleError || labelsError) && (
        <Banner tone="danger">
          {refusal(practitionersError?.message ?? scheduleError?.message ?? labelsError?.message)}
        </Banner>
      )}

      <StatGrid
        items={[
          {
            label: "Waiting room",
            value: waiting,
            detail: "in the waiting room",
            tone: waiting > 0 ? "warn" : "default",
          },
          {
            label: "Expected",
            value: booked,
            detail: "still expected",
            tone: booked > 0 ? "accent" : "default",
          },
          {
            label: "Completed",
            value: completed,
            detail: "visits seen today",
          },
          {
            label: "Total today",
            value: appointments.length,
            detail: "on the board",
          },
        ]}
      />

      <SectionCard
        title={isToday ? "Today's board" : `Board for ${activeDate}`}
        description="Check in arrivals, mark no-shows, cancel appointments, or open billing."
        noPadding
      >
        {appointments.length === 0 ? (
          <EmptyState
            icon={<Clock className="h-5 w-5" aria-hidden="true" />}
            title="Nothing scheduled for this day yet."
            description="Book a visit to add the first patient to today's board."
            actionHref="/schedule"
            actionLabel="Book a visit"
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-line bg-sunken/60 font-mono text-[11px] uppercase tracking-[0.08em] text-ink-4">
                <tr>
                  {["Local", "Patient", "Provider", "Status", "Visit", "Actions"].map((h) => (
                    <th key={h} className="whitespace-nowrap px-4 py-2.5 font-medium">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {appointments.map((a) => {
                  const open = a.status === "booked";
                  const arrived = a.status === "arrived";
                  return (
                    <tr
                      key={a.id}
                      className="align-top transition-colors hover:bg-hover/50"
                    >
                      <td className="whitespace-nowrap px-4 py-3 font-mono text-xs tabular-nums text-ink-2">
                        {localTime(a.start_time_local ?? a.start_time)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <Link
                            href={`/patients/${a.patient_id}`}
                            className="font-medium text-accent-ink underline-offset-2 hover:underline"
                          >
                            {labelFor(a.id)}
                          </Link>
                          {a.is_overbook && (
                            <span className="rounded-[var(--radius-sm)] border border-warn/35 bg-warn-surface px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.06em] text-warn">
                              overbook
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-ink-2">
                        {who(a.practitioner_id)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <StatusBadge status={a.status} />
                      </td>
                      <td className="max-w-xs truncate px-4 py-3 text-ink-3">
                        {a.description ?? "—"}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {open && (
                            <>
                              <form action={arriveAppointment}>
                                <input type="hidden" name="appointmentId" value={a.id} />
                                {selectedDate && <input type="hidden" name="date" value={selectedDate} />}
                                <SubmitButton className="rounded-[var(--radius-sm)] bg-accent px-2.5 py-1 text-xs font-semibold text-accent-fg hover:bg-accent-hover">
                                  Arrive
                                </SubmitButton>
                              </form>
                              <form action={markNoShow}>
                                <input type="hidden" name="appointmentId" value={a.id} />
                                {selectedDate && <input type="hidden" name="date" value={selectedDate} />}
                                <SubmitButton className="rounded-[var(--radius-sm)] border border-line-strong bg-surface px-2.5 py-1 text-xs font-medium text-ink-2 hover:bg-hover hover:text-ink">
                                  No-show
                                </SubmitButton>
                              </form>
                            </>
                          )}
                          {(open || arrived) && (
                            <form action={cancelAppointment}>
                              <input type="hidden" name="appointmentId" value={a.id} />
                              {selectedDate && <input type="hidden" name="date" value={selectedDate} />}
                              <SubmitButton className="rounded-[var(--radius-sm)] px-2.5 py-1 text-xs font-medium text-ink-3 hover:bg-danger-surface hover:text-danger">
                                Cancel
                              </SubmitButton>
                            </form>
                          )}
                          {(arrived || a.status === "fulfilled") && (
                            <form action={billAppointment}>
                              <input type="hidden" name="appointmentId" value={a.id} />
                              <input type="hidden" name="patientId" value={a.patient_id} />
                              <SubmitButton className="rounded-[var(--radius-sm)] border border-line-strong bg-surface px-2.5 py-1 text-xs font-medium text-ink-2 hover:bg-hover hover:text-ink">
                                Bill
                              </SubmitButton>
                            </form>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>
    </div>
  );
}
