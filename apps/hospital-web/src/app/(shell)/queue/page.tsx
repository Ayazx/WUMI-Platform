import styles from "@/components/ui/desk-table.module.css";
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
import { cancelAppointment, markNoShow, openArrivedConsultation } from "./actions";
import { AppointmentContextFields, ReceptionCheckIn } from "./appointment-context";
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
  is_overbook: boolean;
  practitioner_id: string;
};

function appointmentTime(appointment: Appointment, timeZone?: string) {
  if (appointment.start_time_local) return appointment.start_time_local.slice(11, 16);
  if (!appointment.start_time) return "Time unavailable";
  const date = new Date(appointment.start_time);
  if (!Number.isFinite(date.getTime())) return "Time unavailable";
  return new Intl.DateTimeFormat("en-GB", { timeZone: timeZone || "UTC", hour: "2-digit", minute: "2-digit" }).format(date);
}

function isoDateInZone(date: Date, timeZone?: string | null): string {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: timeZone || "UTC",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(date);
  } catch {
    return Number.isFinite(date.getTime()) ? date.toISOString().slice(0, 10) : "";
  }
}

export default async function QueuePage({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string; err?: string; date?: string }>;
}) {
  const sp = await searchParams;
  const requestedDay = sp.date && /^\d{4}-\d{2}-\d{2}$/.test(sp.date)
    ? new Date(`${sp.date}T00:00:00Z`)
    : null;
  const selectedDate = requestedDay && Number.isFinite(requestedDay.getTime()) &&
    requestedDay.toISOString().slice(0, 10) === sp.date ? sp.date : null;
  const dateRangeArgs = selectedDate
    ? {
        p_from: new Date(Date.parse(`${selectedDate}T00:00:00Z`) - 14 * 3600 * 1000).toISOString(),
        p_to: new Date(Date.parse(`${selectedDate}T00:00:00Z`) + 38 * 3600 * 1000).toISOString(),
      }
    : {};
  const supabase = await createServerSupabase();

  const [facility, { data: { user } }] = await Promise.all([
    selectedFacilityDetail(supabase),
    supabase.auth.getUser(),
  ]);
  // This facility's clinicians only (migration 271), not every practitioner on the platform.
  const { data: practitioners, error: practitionersError } = facility
    ? await supabase.rpc("api_list_facility_clinicians", { p_organization_id: facility.id })
    : { data: null, error: null };
  const people = (Array.isArray(practitioners) ? practitioners : []) as {
    id: string;
    label: string;
    user_id: string;
  }[];

  // Reception's day board: every practitioner's book for the facility-local day,
  // merged here because api_get_provider_schedule is per-provider (and defaults `from`
  // to the facility's own local day start, which is the day reception means).
  const [schedules, roomingPermission] = facility
    ? await Promise.all([
        Promise.all(people.map((p) =>
          supabase
            .rpc("api_get_provider_schedule", {
              p_practitioner_id: p.id,
              p_organization_id: facility.id,
              ...dateRangeArgs,
            })
            .then(({ data, error }) => ({ data, error })),
        )),
        supabase.rpc("api_can_record_appointment_rooming", { p_organization_id: facility.id }),
      ])
    : [[], null];
  const canRecordRooming = roomingPermission?.data === true && !roomingPermission.error;

  const scheduleError = schedules.find((s) => s.error)?.error ?? null;
  const rows = new Map<string, Appointment>();
  for (const schedule of schedules) {
    const list = (schedule.data as { appointments?: Appointment[] } | null)?.appointments ?? [];
    for (const a of list) {
      const startsOn = a.start_time_local?.slice(0, 10) ??
        (a.start_time ? isoDateInZone(new Date(a.start_time), facility?.timezone) : null);
      if (selectedDate && startsOn !== selectedDate) {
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
    (labels as Record<string, { patient_label?: string }> | null)?.[id]?.patient_label ?? "Patient name unavailable";

  const who = (id: string) =>
    people.find((p) => p.id === id)?.label ?? "Provider";

  const waiting = appointments.filter((a) => a.status === "arrived").length;
  const booked = appointments.filter((a) => a.status === "booked").length;
  const completed = appointments.filter((a) => a.status === "fulfilled").length;

  const now = new Date();
  const today = isoDateInZone(now, facility?.timezone);
  const nextDay = new Date(`${today}T12:00:00Z`);
  nextDay.setUTCDate(nextDay.getUTCDate() + 1);
  const tomorrow = nextDay.toISOString().slice(0, 10);
  const activeDate = selectedDate ?? today;
  const scheduleHref = `/schedule?date=${activeDate}`;
  const isToday = !selectedDate || selectedDate === today;
  const isTomorrow = selectedDate === tomorrow;

  return (
    <div>
      <PageHeader
        kicker="Front desk"
        title="Waiting room"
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
                  className="min-h-[32px] rounded-[var(--radius-sm)] border border-line-strong bg-sunken px-2.5 py-1.5 text-xs font-medium text-ink-2 transition-colors hover:bg-hover hover:text-ink"
                >
                  View
                </button>
              </form>
            </div>
            <Link href="/reception" className="rounded-[var(--radius-sm)] border border-line-strong bg-raised px-3 py-2 text-xs font-semibold text-ink">
              Find or scan patient
            </Link>
            <Link
              href={scheduleHref}
              className="inline-flex items-center gap-2 rounded-[var(--radius-sm)] bg-accent px-3.5 py-2 text-xs font-semibold text-accent-fg transition-colors hover:bg-accent-hover"
            >
              <CalendarPlus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Book a visit</span>
            </Link>
          </div>
        }
      />

      {sp.ok && <Banner>{sp.ok === "booked" ? `Appointment booked for ${activeDate}${facility ? ` at ${facility.name}` : ""}.` : sp.ok === "arrived" ? "Patient checked in to the waiting room." : "Updated."}</Banner>}
      {sp.err && <Banner tone="warn">{refusal(sp.err)}</Banner>}
      {(practitionersError || scheduleError || labelsError) && (
        <Banner tone="danger">
          {refusal(practitionersError?.message ?? scheduleError?.message ?? labelsError?.message)}
        </Banner>
      )}

      {facility && !practitionersError && !scheduleError && <StatGrid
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
            detail: activeDate,
          },
          {
            label: "Appointments",
            value: appointments.length,
            detail: activeDate,
          },
        ]}
      />}

      <SectionCard
        title={`Appointments for ${activeDate}`}
        description="Check in arrivals, mark no-shows, cancel appointments, or open billing."
        noPadding
      >
        {(scheduleError || practitionersError) && appointments.length === 0 ? (
          <p className="p-4 text-sm text-ink-2">The appointment list could not be loaded. Refresh to try again.</p>
        ) : !facility ? (<p className="p-4 text-sm text-ink-2">Select a facility to see its appointments.</p>) : appointments.length === 0 ? (
          <EmptyState
            icon={<Clock className="h-5 w-5" aria-hidden="true" />}
            title="Nothing scheduled for this day yet."
            description="Book an appointment for the selected day."
            actionHref={scheduleHref}
            actionLabel="Book a visit"
          />
        ) : (
          <div role="region" aria-label="Appointment list" tabIndex={0} className="overflow-x-auto">
            <table aria-label="Appointments for the selected date" role="table" className={`${styles.table} w-full text-left text-sm`}>
              <thead role="rowgroup" className="border-b border-line bg-sunken/60 font-mono text-[11px] uppercase tracking-[0.08em] text-ink-4">
                <tr role="row">
                  {["Local", "Patient", "Provider", "Status", "Actions"].map((h) => (
                    <th scope="col" role="columnheader" key={h} className="whitespace-nowrap px-4 py-2.5 font-medium">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody role="rowgroup" className="divide-y divide-line">
                {appointments.map((a) => {
                  const open = a.status === "booked";
                  const arrived = a.status === "arrived";
                  // A no-show cannot be undone here; offer it only once the appointment time has come.
                  const started = !!a.start_time && new Date(a.start_time).getTime() <= now.getTime();
                  const assignedToMe = user && people.some((p) => p.id === a.practitioner_id && p.user_id === user.id);
                  const context = { appointmentId: a.id, patientId: a.patient_id, facilityId: facility.id, date: selectedDate };
                  return (
                    <tr role="row"
                      key={a.id}
                      className="align-top transition-colors hover:bg-hover/50"
                    >
                      <td role="cell" data-label="Local time" className="whitespace-nowrap px-4 py-3 font-mono text-xs tabular-nums text-ink-2">
                        {appointmentTime(a, facility?.timezone)}
                      </td>
                      <td role="cell" data-wide="true" data-label="Patient" className="whitespace-nowrap px-4 py-3">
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
                      <td role="cell" data-label="Clinician" className="whitespace-nowrap px-4 py-3 text-ink-2">
                        {who(a.practitioner_id)}
                      </td>
                      <td role="cell" data-label="Status" className="whitespace-nowrap px-4 py-3">
                        <StatusBadge status={a.status} />
                      </td>
                      <td role="cell" data-wide="true" data-label="Actions" className="whitespace-nowrap px-4 py-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {open && (
                            <>
                              {isToday && <ReceptionCheckIn context={context} />}
                              {started && <details className="max-w-full text-sm">
                                <summary className="cursor-pointer rounded-[var(--radius-sm)] px-2 py-1 text-xs font-medium text-ink-2">Mark as no-show</summary>
                                <p className="my-2 max-w-56 whitespace-normal text-xs text-ink-2">Mark {labelFor(a.id)} as absent for this appointment?</p>
                                <form action={markNoShow}>
                                  <AppointmentContextFields {...context} />
                                  <SubmitButton className="min-h-[32px] rounded-[var(--radius-sm)] border border-line-strong bg-surface px-2.5 py-1.5 text-xs font-medium text-ink-2 hover:bg-hover hover:text-ink">
                                    Confirm no-show
                                  </SubmitButton>
                                </form>
                              </details>}
                            </>
                          )}
                          {(open || arrived) && (
                            <details className="max-w-full text-sm">
                              <summary className="cursor-pointer rounded-[var(--radius-sm)] px-2 py-1 text-xs font-medium text-ink-2">Cancel appointment</summary>
                              <p className="my-2 max-w-56 whitespace-normal text-xs text-ink-2">Cancel the appointment for {labelFor(a.id)} at {appointmentTime(a, facility?.timezone)} on {activeDate}?</p>
                              <form action={cancelAppointment}>
                                <AppointmentContextFields {...context} />
                                <SubmitButton className="min-h-[32px] rounded-[var(--radius-sm)] px-2.5 py-1.5 text-xs font-medium text-ink-3 hover:bg-danger-surface hover:text-danger">
                                  Confirm cancel
                                </SubmitButton>
                              </form>
                            </details>
                          )}
                          {arrived && (canRecordRooming || assignedToMe) && (
                            <Link href={`/queue/rooming/${a.id}`} className="rounded-[var(--radius-sm)] border border-line-strong bg-surface px-2.5 py-1 text-xs font-medium text-accent-ink hover:bg-hover">
                              Rooming vitals
                            </Link>
                          )}
                          {arrived && assignedToMe && (
                            <form action={openArrivedConsultation}>
                              <AppointmentContextFields {...context} />
                              <SubmitButton className="rounded-[var(--radius-sm)] bg-accent px-2.5 py-1 text-xs font-semibold text-accent-fg hover:bg-accent-hover">
                                Open consultation
                              </SubmitButton>
                            </form>
                          )}
                          {(arrived || a.status === "fulfilled") && (
                            <form action={billAppointment}>
                              <input type="hidden" name="appointmentId" value={a.id} />
                              <input type="hidden" name="patientId" value={a.patient_id} />
                              <SubmitButton className="min-h-[32px] rounded-[var(--radius-sm)] border border-line-strong bg-surface px-2.5 py-1.5 text-xs font-medium text-ink-2 hover:bg-hover hover:text-ink">
                                Open billing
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
