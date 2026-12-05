import Link from "next/link";
import type { SupabaseClient } from "@supabase/supabase-js";
import { ArrowUpRight, Building2, CalendarDays, Clock, Stethoscope } from "lucide-react";
import { appointmentTime } from "./appointment-time";

type Visit = { id: string; start_time: string | null; timezone: string | null; status: string };
type Labels = { facility_label?: string; practitioner_label?: string; practitioner_specialty?: string };

export async function readNextVisit(supabase: SupabaseClient, patientId: string) {
  const { data, error } = await supabase.from("appointments")
    .select("id, start_time, timezone, status")
    .eq("patient_id", patientId)
    .in("status", ["booked", "pending", "arrived"])
    .or(`start_time.gte.${new Date().toISOString()},start_time.is.null`)
    .order("start_time", { ascending: true, nullsFirst: false })
    .limit(1);
  const visit = (data?.[0] ?? null) as Visit | null;
  if (error || !visit) return { visit: null, labels: null, unavailable: Boolean(error) };
  const result = await supabase.rpc("api_get_appointment_labels", { p_appointment_ids: [visit.id] });
  const labels = result.error ? null : (result.data?.[visit.id] ?? null) as Labels | null;
  return { visit, labels, unavailable: false };
}

export function NextVisit({ visit, labels, unavailable }: Awaited<ReturnType<typeof readNextVisit>>) {
  const when = appointmentTime(visit?.start_time ?? null, visit?.timezone);
  return (
    <section aria-labelledby="next-visit-heading" className="relative min-w-0 rounded-[var(--radius-lg)] border border-line bg-accent-surface p-5 text-ink sm:p-7">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="next-visit-heading" className="inline-flex items-center gap-2 text-sm font-semibold">
          <CalendarDays aria-hidden="true" className="size-4 text-accent-ink" /> Your next appointment
        </h2>
        {visit && <span className="rounded-full border border-line-strong bg-surface px-2.5 py-1 text-xs font-medium">
          {visit.status === "pending" ? "Pending" : visit.status === "arrived" ? "Checked in" : "Booked"}
        </span>}
      </div>
      {visit ? (
        <div className="mt-6 flex min-w-0 items-start gap-4">
          {when && <div aria-hidden="true" className="grid min-w-16 shrink-0 place-items-center rounded-[var(--radius-md)] border border-line-strong bg-surface px-2.5 py-2 shadow-[var(--lift-sm)]">
            <span className="text-xs font-semibold uppercase tracking-wide text-accent-ink">{when.month}</span>
            <span className="text-3xl font-semibold leading-tight tabular-nums">{when.day}</span>
          </div>}
          <div className="min-w-0">
            <h3 className="break-words font-serif text-2xl leading-tight sm:text-3xl">{labels?.facility_label || "Clinic appointment"}</h3>
            {labels?.practitioner_label && <p className="mt-2 flex items-center gap-2 text-sm text-ink-2">
              <Stethoscope aria-hidden="true" className="size-4 shrink-0" /> {labels.practitioner_label}
              {labels.practitioner_specialty ? ` · ${labels.practitioner_specialty}` : ""}
            </p>}
            <p className="mt-2 flex items-start gap-2 text-sm text-ink-2"><Clock aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
              {when ? <time dateTime={visit.start_time!}>{when.date} · {when.time}</time> : "Time to be confirmed"}
            </p>
          </div>
        </div>
      ) : (
        <div className="my-6 max-w-md">
          <h3 className="font-serif text-2xl leading-tight sm:text-3xl">{unavailable ? "Appointment details unavailable" : "No upcoming appointment"}</h3>
          <p className="mt-2 text-sm text-ink-2">{unavailable ? "Open Appointments to check your bookings." : "Choose a clinician and an available time at your clinic."}</p>
        </div>
      )}
      <div className="mt-5 flex flex-wrap gap-3 border-t border-line pt-4">
        <Link className="inline-flex min-h-10 items-center gap-2 rounded-[var(--radius-sm)] bg-accent px-3.5 py-2 text-sm font-semibold text-accent-fg hover:bg-accent-hover"
          href={visit || unavailable ? "/patient/appointments#upcoming-visits-heading" : "/patient/appointments#book-appointment-heading"}>
          {visit ? "View appointment" : unavailable ? "View appointments" : "Book an appointment"}
          <ArrowUpRight aria-hidden="true" className="size-4" />
        </Link>
        <Link href="/patient/messages" className="inline-flex min-h-10 items-center gap-2 rounded-[var(--radius-sm)] px-2.5 py-2 text-sm font-semibold text-accent-ink underline-offset-4 hover:underline">
          <Building2 aria-hidden="true" className="size-4" /> Care team messages
        </Link>
      </div>
    </section>
  );
}
