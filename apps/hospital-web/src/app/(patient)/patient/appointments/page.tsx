import { dentalStageButton, dentalStageWorkspaceEnabled } from "@/lib/dental-stage";
import Link from "next/link";
import { Building2, Calendar, Clock, Stethoscope, XCircle } from "lucide-react";
import { MotionEnter } from "@/components/motion/motion-enter";
import {
  AppointmentBookingForm,
  type BookableProvider,
  type BookingSubject,
} from "@/components/patient/appointment-booking-form";
import {
  readCachedPatientContext,
} from "@/components/patient/patient-data";
import {
  PatientReferralsCard,
  parsePatientReferrals,
  type PatientReferralRow,
} from "@/components/patient/patient-referrals-card";
import { appointmentTime } from "@/components/patient/appointment-time";
import { Banner } from "@/components/ui/banner";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { RetryPatientLoad } from "@/components/patient/retry-patient-load";
import { StatusBadge } from "@/components/ui/status-badge";
import { SubmitButton } from "@/components/ui/submit-button";
import { refusal } from "@/lib/errors";
import { createServerSupabase } from "@/lib/supabase/server";
import { cancelMyAppointment } from "./actions";

export const instant = false;

type AppointmentRow = {
  id: string;
  patient_id: string;
  status: string;
  start_time: string | null;
  end_time: string | null;
  description: string | null;
  created_at: string;
  timezone: string | null;
};

type AppointmentLabel = {
  practitioner_label?: string | null;
  practitioner_specialty?: string | null;
  facility_label?: string | null;
  facility_type?: string | null;
};

const CANCELLABLE = new Set(["booked", "pending", "arrived"]);

function partitionAppointments(appointments: AppointmentRow[]) {
  const now = Date.now();
  const upcoming = appointments
    .filter(
      (a) =>
        CANCELLABLE.has(a.status) &&
        (!a.start_time || Date.parse(a.start_time) >= now),
    )
    .sort(
      (a, b) =>
        (a.start_time ? Date.parse(a.start_time) : Infinity) -
        (b.start_time ? Date.parse(b.start_time) : Infinity),
    );
  const past = appointments.filter((a) => !upcoming.some((u) => u.id === a.id));

  return { upcoming, past };
}

export default async function PatientAppointmentsPage({
  searchParams,
}: {
  searchParams: Promise<{ receipt?: string; moved?: string; cancelled?: string; err?: string }>;
}) {
  const sp = await searchParams;
  const ctx = await readCachedPatientContext();
  const patient = ctx?.patient ?? null;
  const supabase = await createServerSupabase();
  // FB-D40: studios that take online dental bookings; self-service was reachable only from WhatsApp links.
  const studiosPromise = patient
    ? supabase.rpc("api_list_online_dental_studios").then((r) => (Array.isArray(r.data) ? r.data as { id: string; name: string }[] : []), () => [])
    : Promise.resolve([] as { id: string; name: string }[]);

  let appointments: AppointmentRow[] = [];
  let labels: Record<string, AppointmentLabel> = {};
  let subjects: BookingSubject[] = [];
  let providers: BookableProvider[] = [];
  let referrals: PatientReferralRow[] = [];
  let bookingUnavailable = false;
  let referralsUnavailable = false;
  let loadError: string | null = null;

  let historyError = false;
  if (patient) {
    const now = new Date().toISOString();
    const columns = "id, patient_id, status, start_time, end_time, description, created_at, timezone";
    const subjectsPromise = supabase.rpc("api_list_booking_subjects").then((response) => response);
    const appointmentsPromise = subjectsPromise.then((response) => {
      const authorizedSubjects = Array.isArray(response.data) && !response.error
        ? (response.data as BookingSubject[]) : [];
      const ids = [...new Set([patient.id, ...authorizedSubjects.map((subject) => subject.patient_id)])];
      return Promise.all([
        supabase
          .from("appointments")
          .select(columns)
          .in("patient_id", ids)
          .in("status", ["booked", "pending", "arrived"])
          .or(`start_time.gte.${now},start_time.is.null`)
          .order("start_time", { ascending: true, nullsFirst: false }).limit(60),
        supabase.from("appointments").select(columns)
          .in("patient_id", ids)
          .or(`start_time.lt.${now},status.not.in.(booked,pending,arrived)`)
          .neq("status", "entered-in-error")
          .order("start_time", { ascending: false, nullsFirst: false })
          .limit(60),
      ]);
    });
    const [[apptsRes, historyRes], subjectsRes, providersRes, referralsRes] =
      await Promise.all([
        appointmentsPromise,
        subjectsPromise,
        supabase.rpc("api_search_providers", {
          p_query: "",
          p_mode: "provider",
          p_organization_id: null,
          p_specialty_code: null,
        }),
        supabase.rpc("api_list_my_referrals").then(
          (res) => (res.error ? { data: null } : res),
          () => ({ data: null }),
        ),
      ]);

    bookingUnavailable = Boolean(subjectsRes.error || providersRes.error);
    referralsUnavailable = referralsRes.data == null;
    referrals = parsePatientReferrals(referralsRes.data);

    if (apptsRes.error) loadError = apptsRes.error.message;
    historyError = Boolean(historyRes.error);
    appointments = [...new Map(
      [...(apptsRes.data ?? []), ...(historyRes.data ?? [])].map((row) => [row.id, row as AppointmentRow])
    ).values()];
    subjects = Array.isArray(subjectsRes.data)
      ? (subjectsRes.data as BookingSubject[])
      : [
          {
            patient_id: patient.id,
            label: [patient.given_name, patient.family_name]
              .filter(Boolean)
              .join(" "),
            relationship: null,
            is_self: true,
          },
        ];

    if (Array.isArray(providersRes.data)) {
      providers = (providersRes.data as BookableProvider[]).filter(
        (p) =>
          p.practitioner_id &&
          Array.isArray(p.organizations) &&
          p.organizations.length > 0,
      );
    }

    if (appointments.length > 0) {
      const labelRes = await supabase.rpc("api_get_appointment_labels", {
        p_appointment_ids: appointments.map((a) => a.id),
      });
      if (
        !labelRes.error &&
        labelRes.data &&
        typeof labelRes.data === "object"
      ) {
        labels = labelRes.data as Record<string, AppointmentLabel>;
      }
    }
  }

  const { upcoming, past } = partitionAppointments(appointments);
  const bookingReceipt = upcoming.some((visit) => visit.id === sp.receipt && visit.status === "booked");
  const movedReceipt = upcoming.some((visit) => visit.id === sp.moved && visit.status === "booked");
  const cancelledReceipt = past.some((visit) => visit.id === sp.cancelled && visit.status === "cancelled");
  const subjectLabel = (visit: AppointmentRow) => visit.patient_id === patient?.id
    ? null
    : subjects.find((subject) => subject.patient_id === visit.patient_id)?.label ?? "Dependent";

  const onlineStudios = await studiosPromise;
  return (
    <div className="space-y-8">
      <PageHeader
        title="Appointments"
        subtitle="Choose a time with your clinic or review a visit you have already booked."
        actions={dentalStageWorkspaceEnabled() ? <>
          <Link className={dentalStageButton} href="/patient/dental">Dental treatment</Link>
          <Link className={dentalStageButton} href="/patient/appointments/whatsapp">WhatsApp reminders</Link>
        </> : undefined}
      />

      <div>
        {sp.err && <Banner tone="warn">{refusal(sp.err)}</Banner>}
        {loadError && <Banner tone="warn">{refusal(loadError)}</Banner>}
        {bookingReceipt && <Banner>The appointment was booked.</Banner>}
        {movedReceipt && <Banner>The new appointment time was confirmed.</Banner>}
        {cancelledReceipt && <Banner>The appointment was cancelled.</Banner>}
      </div>

      {patient && onlineStudios.length > 0 && (
        <SectionCard title="Book a dental visit online" description="These studios let you book, move or cancel a visit yourself.">
          <ul className="space-y-3">
            {onlineStudios.map((studio) => (
              <li key={studio.id} className="flex flex-wrap items-center gap-3">
                <span className="min-w-0 font-semibold text-ink">{studio.name}</span>
                <Link className={dentalStageButton} href={`/patient/appointments/self-service/${studio.id}/book`}>Book</Link>
                <Link className={dentalStageButton} href={`/patient/appointments/self-service/${studio.id}/move`}>Move</Link>
                <Link className={dentalStageButton} href={`/patient/appointments/self-service/${studio.id}/cancel`}>Cancel</Link>
              </li>
            ))}
          </ul>
        </SectionCard>
      )}

      {!patient ? (
        <SectionCard>
          <EmptyState
            icon={<Calendar className="h-5 w-5" aria-hidden="true" />}
            title="No patient record linked yet"
            description="Complete your profile or claim a walk-in clinic record to book and manage appointments."
            actionHref="/patient/profile"
            actionLabel="Link my clinic record"
          />
        </SectionCard>
      ) : (
        <div className="grid gap-6 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)]">
          <div className="space-y-6">
            {/* Upcoming Appointments */}
            <MotionEnter>
              <SectionCard
                title="Upcoming visits"
                titleId="upcoming-visits-heading"
                description="Scheduled visits, with the closest date first. Times use the appointment’s time zone."
                noPadding={!loadError && upcoming.length === 0}
              >
                {loadError ? (
                  <div>
                    <p role="status" className="text-sm text-ink-2">
                      Upcoming visits are temporarily unavailable.
                    </p>
                    <RetryPatientLoad />
                  </div>
                ) : upcoming.length === 0 ? (
                  <EmptyState
                    icon={<Calendar className="h-5 w-5" aria-hidden="true" />}
                    title="No upcoming appointments"
                    description="Choose a clinician and available slot in the booking panel to schedule your next visit."
                  />
                ) : (
                  <ul className="divide-y divide-line">
                    {upcoming.map((appt) => {
                      const lbl = labels[appt.id];
                      const when = appointmentTime(appt.start_time, appt.timezone);
                      const displayTime = when ? `${when.date} · ${when.time}` : "Time to be confirmed";
                      return (
                        <li
                          key={appt.id}
                          className="flex flex-col items-start gap-4 py-4 first:pt-0 last:pb-0 sm:flex-row sm:flex-wrap sm:justify-between"
                        >
                          <div className="min-w-0 w-full space-y-1 break-words sm:w-auto sm:flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <Stethoscope
                                className="h-4 w-4 shrink-0 text-accent-ink"
                                aria-hidden="true"
                              />
                              <p className="text-sm font-semibold text-ink">
                                {lbl?.practitioner_label ??
                                  "Assigned Clinician"}
                              </p>
                              <StatusBadge status={appt.status} />
                            </div>
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-3">
                              {lbl?.practitioner_specialty && (
                                <span>{lbl.practitioner_specialty}</span>
                              )}
                              {lbl?.facility_label && (
                                <span className="inline-flex items-center gap-1">
                                  <Building2
                                    className="h-3.5 w-3.5"
                                    aria-hidden="true"
                                  />
                                  <span>{lbl.facility_label}</span>
                                </span>
                              )}
                            </div>
                            {subjectLabel(appt) && <p className="text-xs text-ink-2">Patient {subjectLabel(appt)}</p>}
                            <p className="inline-flex items-center gap-1.5 font-mono text-xs tabular-nums text-ink-2">
                              <Clock
                                className="h-3.5 w-3.5 text-tide"
                                aria-hidden="true"
                              />
                              <span>{displayTime}</span>
                            </p>
                            {appt.description && (
                              <p className="text-xs text-ink-2">
                                {appt.description}
                              </p>
                            )}
                          </div>

                          <div className="w-full space-y-2 sm:w-auto sm:max-w-sm print:hidden">
                            {appt.status === "booked" && lbl?.facility_type !== "dental" && (
                              <Link href={`/patient/appointments/move/${appt.id}`} className="rounded-[var(--radius-sm)] px-2 py-1 text-xs font-semibold text-accent-ink underline-offset-2 hover:underline">
                                Change appointment time
                              </Link>
                            )}
                          <details>
                            <summary className="cursor-pointer rounded-[var(--radius-sm)] px-2 py-1 text-xs text-ink-2">
                              Cancel appointment
                            </summary>
                            <p className="my-2 text-sm text-ink">
                              Cancel the visit with{" "}
                              {lbl?.practitioner_label || "your clinician"}
                              {appt.start_time
                                ? " on " + displayTime
                                : ""}
                              ?
                            </p>
                            <form action={cancelMyAppointment}>
                              <input
                                type="hidden"
                                name="appointmentId"
                                value={appt.id}
                              />
                              <SubmitButton className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-danger/35 bg-danger-surface px-3 py-1.5 text-xs font-semibold text-danger hover:bg-danger/20">
                                <XCircle
                                  className="h-3.5 w-3.5"
                                  aria-hidden="true"
                                />
                                <span>Confirm cancellation</span>
                              </SubmitButton>
                            </form>
                          </details>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </SectionCard>
            </MotionEnter>
          </div>
          {/* Book Appointment Form */}
          <MotionEnter delayMs={120}>
            <SectionCard
              title="Book an appointment"
              titleId="book-appointment-heading"
              description="Live slot availability straight from each clinician's schedule."
            >
              {bookingUnavailable ? (
                <Banner tone="warn">
                  Booking options could not be loaded. Refresh this page to try
                  again.
                </Banner>
              ) : (
                <AppointmentBookingForm
                  subjects={subjects}
                  providers={providers}
                />
              )}
            </SectionCard>
          </MotionEnter>
          <div className="space-y-6 lg:col-span-2">
            <details className="rounded-[var(--radius-md)] border border-line bg-raised p-4">
              <summary className="cursor-pointer font-semibold text-ink">
                Past and cancelled visits
                {historyError ? "" : " (" + past.length + ")"}
              </summary>
              {/* Past Appointments */}
              <MotionEnter delayMs={80}>
                <SectionCard
                  title="Past & cancelled visits"
                  titleId="past-visits-heading"
                  description="Historical appointments across your Wumi clinics."
                  noPadding={!historyError && past.length === 0}
                >
                  {historyError ? (
                    <p className="text-sm text-ink-2">
                      Previous visits could not be loaded.
                    </p>
                  ) : past.length === 0 ? (
                    <EmptyState
                      icon={<Clock className="h-5 w-5" aria-hidden="true" />}
                      title="No past appointments"
                      description="Completed and cancelled appointments will remain listed here for reference."
                    />
                  ) : (
                    <ul className="divide-y divide-line">
                      {past.map((appt) => {
                        const lbl = labels[appt.id];
                        const when = appointmentTime(appt.start_time || appt.end_time, appt.timezone);
                        return (
                          <li
                            key={appt.id}
                            className="flex flex-wrap items-start justify-between gap-3 py-3 first:pt-0 last:pb-0"
                          >
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <p className="text-sm font-medium text-ink">
                                  {lbl?.practitioner_label ?? "Clinician visit"}
                                </p>
                                <StatusBadge status={appt.status} />
                              </div>
                              {subjectLabel(appt) && <p className="text-xs text-ink-2">Patient {subjectLabel(appt)}</p>}
                              <p className="mt-0.5 text-xs text-ink-3">
                                {[
                                  lbl?.practitioner_specialty,
                                  lbl?.facility_label,
                                ]
                                  .filter(Boolean)
                                  .join(" · ") ||
                                  appt.description ||
                                  "Clinic appointment"}
                              </p>
                            </div>
                            <span className="min-w-0 font-mono text-xs tabular-nums text-ink-3">
                              {when ? `${when.date} · ${when.time}` : "Time unavailable"}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </SectionCard>
              </MotionEnter>
            </details>
            {/* Specialist Referrals */}
            <MotionEnter delayMs={100}>
              {referralsUnavailable ? (
                <Banner tone="warn">Referrals could not be loaded.</Banner>
              ) : (
                <PatientReferralsCard
                  referrals={referrals}
                  titleId="appointments-referrals-heading"
                />
              )}
            </MotionEnter>
          </div>
        </div>
      )}
    </div>
  );
}
