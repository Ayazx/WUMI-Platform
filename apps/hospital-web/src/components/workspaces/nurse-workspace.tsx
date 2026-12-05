import styles from "./workspace.module.css";
import type { SupabaseClient } from "@supabase/supabase-js";
import { MotionEnter } from "@/components/motion/motion-enter";
import { Banner } from "@/components/ui/banner";
import { StatusBadge } from "@/components/ui/status-badge";
import { refusal } from "@/lib/errors";
import {
  ActionGrid,
  KpiGrid,
  WorkspaceAnalyticsPulse,
  WorkspaceHeader,
  WorkspaceListSection,
  QueueRow,
  extractRoleDailyBarData,
  facilityDayOrdinal,
  type ActionCardItem,
  type KpiItem,
} from "./workspace-ui";

type Appointment = {
  id: string;
  status: string;
  patient_id: string;
  start_time: string | null;
  start_time_local: string | null;
  description: string | null;
  practitioner_id: string;
};

type Practitioner = {
  id: string;
  given_name: string | null;
  family_name: string | null;
};

function appointmentTime(appointment: Appointment, timezone?: string | null) {
  if (appointment.start_time_local) return appointment.start_time_local.slice(11, 16);
  if (!appointment.start_time) return "Time unavailable";
  const date = new Date(appointment.start_time);
  return Number.isFinite(date.getTime())
    ? new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: timezone || "UTC" }).format(date)
    : "Time unavailable";
}

export async function NurseWorkspace({
  supabase,
  facility,
  email,
  aal,
}: {
  supabase: SupabaseClient;
  facility: { id: string; name: string; timezone?: string | null };
  email?: string | null;
  aal?: string | null;
}) {
  const [{ data: practitioners, error: practitionersError }, analyticsRes] =
    await Promise.all([
      supabase
        .from("practitioners")
        .select("id, given_name, family_name")
        .eq("active", true),
      supabase.rpc("api_get_role_analytics", {
        p_organization_id: facility.id,
        p_role_view: "front_desk",
        p_days: 90,
      }),
    ]);

  const people = (practitioners ?? []) as Practitioner[];

  const schedules = await Promise.all(
    people.map((p) =>
      supabase
        .rpc("api_get_provider_schedule", {
          p_practitioner_id: p.id,
          p_organization_id: facility.id,
        })
        .then(({ data, error }) => ({ data, error })),
    ),
  );

  const scheduleError = schedules.find((s) => s.error)?.error ?? null;
  const rows = new Map<string, Appointment>();
  for (const schedule of schedules) {
    const list =
      (schedule.data as { appointments?: Appointment[] } | null)
        ?.appointments ?? [];
    for (const appt of list) rows.set(appt.id, appt);
  }
  const appointments = [...rows.values()].sort((a, b) =>
    (a.start_time ?? "").localeCompare(b.start_time ?? ""),
  );

  const waitingCount = appointments.filter((a) => a.status === "arrived").length;
  const bookedCount = appointments.filter((a) => a.status === "booked").length;
  const completedCount = appointments.filter(
    (a) => a.status === "fulfilled",
  ).length;

  const activeQueue = [
    ...appointments.filter((a) => a.status === "arrived"),
    ...appointments.filter((a) => a.status === "booked"),
  ].slice(0, 5);

  const previewIds = activeQueue.map((a) => a.id);
  const { data: labels } = previewIds.length
    ? await supabase.rpc("api_get_appointment_patient_labels", {
        p_appointment_ids: previewIds,
      })
    : { data: {} };

  const labelFor = (id: string) =>
    (labels as Record<string, { patient_label?: string }> | null)?.[id]
      ?.patient_label ?? "Patient";

  const providerName = (id: string) => {
    const match = people.find((p) => p.id === id);
    return match ? [match.given_name, match.family_name].filter(Boolean).join(" ") || "Clinician unavailable" : "Clinician unavailable";
  };

  const pulseData = !analyticsRes.error
    ? extractRoleDailyBarData(analyticsRes.data, "arrived", "total")
    : [];

  const kpis: KpiItem[] = [
    {
      label: "Waiting room",
      value: practitionersError || scheduleError ? "Unavailable" : waitingCount,
      detail: "Patients arrived & checked in",
      href: "/queue",
      tone: waitingCount > 0 ? "warn" : "default",
    },
    {
      label: "Booked today",
      value: practitionersError || scheduleError ? "Unavailable" : bookedCount,
      detail: "Expected arrivals remaining",
      href: "/schedule",
      tone: "accent",
    },
    {
      label: "Completed today",
      value: practitionersError || scheduleError ? "Unavailable" : completedCount,
      detail: "Visits fulfilled on today's board",
      href: "/queue",
    },
  ];

  const actions: ActionCardItem[] = [
    {
      href: "/reception/register",
      title: "Register a new patient",
      description: "Check for an existing record first.",
    },
    {
      href: "/schedule",
      title: "Book an appointment",
      description: "Choose a clinician and an available time.",
    },
    {
      href: "/worklist",
      title: "My clinical work",
      description: "Review visits, orders, and handoffs.",
    },
  ];

  return (
    <div className={styles.layout}>
      <MotionEnter delayMs={0}>
        <WorkspaceHeader
          eyebrow="Front desk"
          title={facility.name}
          subtitle="Find patients, check in arrivals, and book visits."
          email={email}
          role="nurse"
          aal={aal}
          timezone={facility.timezone}
          primaryAction={{ label: "Find a patient", href: "/reception" }}
          analyticsHref="/dashboard?view=front_desk"
        />
      </MotionEnter>

      <KpiGrid items={kpis} />

      {(practitionersError || scheduleError) && (
        <Banner tone="danger">
          {refusal(practitionersError?.message ?? scheduleError?.message)}
        </Banner>
      )}


      {!(practitionersError || scheduleError) && (
        <MotionEnter className={styles.work}>
          <WorkspaceListSection
            title="Waiting & upcoming today"
            count={waitingCount + bookedCount}
            actionHref="/queue"
            actionLabel="Open waiting room"
            emptyMessage="No patients are currently waiting or booked on today's board."
          >
            {activeQueue.map((appt) => (
              <QueueRow
                key={appt.id}
                title={labelFor(appt.id)}
                detail={[`Booking ${appointmentTime(appt, facility.timezone)}`, providerName(appt.practitioner_id), appt.description].filter(Boolean).join(" · ")}
                state={<StatusBadge status={appt.status} />}
                href={`/patients/${appt.patient_id}`}
                action="Open chart"
              />
            ))}
          </WorkspaceListSection>
        </MotionEnter>
      )}

      <MotionEnter className={styles.tools}>
        <ActionGrid heading="Front desk actions" items={actions} />
      </MotionEnter>

      {pulseData.length > 0 && (
        <MotionEnter delayMs={120}>
          <WorkspaceAnalyticsPulse
            title="Appointments and check-ins"
            endDay={facilityDayOrdinal(facility.timezone)}
            description="Daily check-ins and fulfilled visits compared against booked appointments."
            ariaLabel="front desk arrivals and total booked appointments chart"
            dashboardHref="/dashboard?view=front_desk"
            data={pulseData}
            series={[
              { key: "arrived", label: "Arrivals & check-ins", tone: "accent" },
              { key: "total", label: "Total booked", tone: "tide" },
            ]}
          />
        </MotionEnter>
      )}

      {analyticsRes.error && <p role="status" className="mt-6 text-sm text-ink-3">Activity trends are unavailable.</p>}
    </div>
  );
}
