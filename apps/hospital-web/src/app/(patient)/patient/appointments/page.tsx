import { Building2, Calendar, Clock, Stethoscope, XCircle } from "lucide-react";
import { MotionEnter } from "@/components/motion/motion-enter";
import {
  AppointmentBookingForm,
  type BookableProvider,
  type BookingSubject,
} from "@/components/patient/appointment-booking-form";
import {
  formatTimestamp,
  readCachedPatientContext,
} from "@/components/patient/patient-data";
import {
  PatientReferralsCard,
  parsePatientReferrals,
  type PatientReferralRow,
} from "@/components/patient/patient-referrals-card";
import { Banner } from "@/components/ui/banner";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { StatusBadge } from "@/components/ui/status-badge";
import { SubmitButton } from "@/components/ui/submit-button";
import { refusal } from "@/lib/errors";
import { createServerSupabase } from "@/lib/supabase/server";
import { cancelMyAppointment } from "./actions";

export const instant = false;

type AppointmentRow = {
  id: string;
  status: string;
  start_time: string | null;
  end_time: string | null;
  description: string | null;
  created_at: string;
};

type AppointmentLabel = {
  practitioner_label?: string | null;
  practitioner_specialty?: string | null;
  facility_label?: string | null;
  facility_type?: string | null;
};

const CANCELLABLE = new Set(["booked", "pending", "arrived"]);

export default async function PatientAppointmentsPage({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string; err?: string }>;
}) {
  const sp = await searchParams;
  const ctx = await readCachedPatientContext();
  const patient = ctx?.patient ?? null;
  const supabase = await createServerSupabase();

  let appointments: AppointmentRow[] = [];
  let labels: Record<string, AppointmentLabel> = {};
  let subjects: BookingSubject[] = [];
  let providers: BookableProvider[] = [];
  let referrals: PatientReferralRow[] = [];
  let loadError: string | null = null;

  if (patient) {
    const [apptsRes, subjectsRes, providersRes, referralsRes] = await Promise.all([
      supabase
        .from("appointments")
        .select("id, status, start_time, end_time, description, created_at")
        .eq("patient_id", patient.id)
        .neq("status", "entered-in-error")
        .order("start_time", { ascending: false, nullsFirst: false })
        .limit(60),
      supabase.rpc("api_list_booking_subjects"),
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

    referrals = parsePatientReferrals(referralsRes.data);

    if (apptsRes.error) loadError = apptsRes.error.message;
    appointments = (apptsRes.data ?? []) as AppointmentRow[];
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
      if (!labelRes.error && labelRes.data && typeof labelRes.data === "object") {
        labels = labelRes.data as Record<string, AppointmentLabel>;
      }
    }
  }

  const nowIso = new Date().toISOString();
  const upcoming = appointments.filter(
    (a) =>
      CANCELLABLE.has(a.status) &&
      (!a.start_time || a.start_time >= nowIso),
  );
  const past = appointments.filter((a) => !upcoming.some((u) => u.id === a.id));

  return (
    <div className="space-y-8">
      <PageHeader
        kicker="Scheduling"
        title="Appointments"
        subtitle="Manage upcoming clinic visits, cancel appointments with one click, or book an open slot with participating clinicians."
      />

      <div>
        {sp.err && <Banner tone="warn">{refusal(sp.err)}</Banner>}
        {loadError && <Banner tone="warn">{refusal(loadError)}</Banner>}
        {sp.ok === "booked" && (
          <Banner>Your appointment has been booked and confirmed.</Banner>
        )}
        {sp.ok === "cancelled" && (
          <Banner>Your appointment has been cancelled.</Banner>
        )}
      </div>

      {!patient ? (
        <SectionCard>
          <EmptyState
            icon={<Calendar className="h-5 w-5" aria-hidden="true" />}
            title="No patient record linked yet"
            description="Complete your profile or claim a walk-in clinic record to book and manage appointments."
            actionHref="/patient/profile"
            actionLabel="Go to Profile & Claim"
          />
        </SectionCard>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)]">
          <div className="space-y-6">
            {/* Upcoming Appointments */}
            <MotionEnter>
              <SectionCard
                title="Upcoming visits"
                titleId="upcoming-visits-heading"
                description={`${upcoming.length} confirmed ${
                  upcoming.length === 1 ? "visit" : "visits"
                } ahead.`}
                noPadding={upcoming.length === 0}
              >
                {upcoming.length === 0 ? (
                  <EmptyState
                    icon={<Calendar className="h-5 w-5" aria-hidden="true" />}
                    title="No upcoming appointments"
                    description="Choose a clinician and available slot in the booking panel to schedule your next visit."
                  />
                ) : (
                  <ul className="divide-y divide-line">
                    {upcoming.map((appt) => {
                      const lbl = labels[appt.id];
                      return (
                        <li
                          key={appt.id}
                          className="flex flex-wrap items-start justify-between gap-4 py-4 first:pt-0 last:pb-0"
                        >
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <Stethoscope
                                className="h-4 w-4 shrink-0 text-accent-ink"
                                aria-hidden="true"
                              />
                              <p className="text-sm font-semibold text-ink">
                                {lbl?.practitioner_label ?? "Assigned Clinician"}
                              </p>
                              <StatusBadge status={appt.status} />
                            </div>
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-3">
                              {lbl?.practitioner_specialty && (
                                <span>{lbl.practitioner_specialty}</span>
                              )}
                              {lbl?.facility_label && (
                                <span className="inline-flex items-center gap-1">
                                  <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>{lbl.facility_label}</span>
                                </span>
                              )}
                            </div>
                            <p className="inline-flex items-center gap-1.5 font-mono text-xs tabular-nums text-ink-2">
                              <Clock className="h-3.5 w-3.5 text-tide" aria-hidden="true" />
                              <span>{formatTimestamp(appt.start_time)}</span>
                            </p>
                            {appt.description && (
                              <p className="text-xs text-ink-2">{appt.description}</p>
                            )}
                          </div>

                          <form action={cancelMyAppointment}>
                            <input
                              type="hidden"
                              name="appointmentId"
                              value={appt.id}
                            />
                            <SubmitButton className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-danger/35 bg-danger-surface px-3 py-1.5 text-xs font-semibold text-danger hover:bg-danger/20">
                              <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Cancel</span>
                            </SubmitButton>
                          </form>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </SectionCard>
            </MotionEnter>

            {/* Past Appointments */}
            <MotionEnter delayMs={80}>
              <SectionCard
                title="Past & cancelled visits"
                titleId="past-visits-heading"
                description="Historical appointments across your Wumi clinics."
                noPadding={past.length === 0}
              >
                {past.length === 0 ? (
                  <EmptyState
                    icon={<Clock className="h-5 w-5" aria-hidden="true" />}
                    title="No past appointments"
                    description="Completed and cancelled appointments will remain listed here for reference."
                  />
                ) : (
                  <ul className="divide-y divide-line">
                    {past.map((appt) => {
                      const lbl = labels[appt.id];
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
                            <p className="mt-0.5 text-xs text-ink-3">
                              {[lbl?.practitioner_specialty, lbl?.facility_label]
                                .filter(Boolean)
                                .join(" · ") || appt.description || "Clinic appointment"}
                            </p>
                          </div>
                          <span className="shrink-0 font-mono text-xs tabular-nums text-ink-3">
                            {formatTimestamp(appt.start_time ?? appt.created_at)}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </SectionCard>
            </MotionEnter>
            {/* Specialist Referrals */}
            <MotionEnter delayMs={100}>
              <PatientReferralsCard
                referrals={referrals}
                titleId="appointments-referrals-heading"
              />
            </MotionEnter>
          </div>

          {/* Book Appointment Form */}
          <MotionEnter delayMs={120}>
            <SectionCard
              title="Book an appointment"
              titleId="book-appointment-heading"
              description="Live slot availability straight from each clinician's schedule."
            >
              <AppointmentBookingForm subjects={subjects} providers={providers} />
            </SectionCard>
          </MotionEnter>
        </div>
      )}
    </div>
  );
}
