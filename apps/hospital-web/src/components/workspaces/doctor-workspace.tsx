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

type WorklistRow = Record<string, unknown>;

type WorklistPatientPreview = {
  patientId: string;
  label: string;
  status: string;
  context: string;
  isDraft: boolean;
};

type Appointment = {
  id: string;
  status: string;
};

function extractWorklistPatients(
  payload: Record<string, unknown>,
): WorklistPatientPreview[] {
  const seen = new Set<string>();
  const previews: WorklistPatientPreview[] = [];

  const buckets = new Set(["draft_encounters", "open_orders", "today_patients", ...Object.keys(payload)]);
  for (const bucket of buckets) {
    const value = payload[bucket];
    if (!Array.isArray(value)) continue;
    for (const raw of value) {
      if (!raw || typeof raw !== "object") continue;
      const row = raw as WorklistRow;
      const patientId = row.patient_id ?? (bucket === "today_patients" ? row.id : null);
      if (typeof patientId !== "string" || !patientId || seen.has(patientId)) continue;
      seen.add(patientId);
      const name = [
        row.patient_given_name ?? row.given_name,
        row.patient_family_name ?? row.family_name,
      ].filter(Boolean).join(" ");
      const label = String(name || row.patient_label || row.patient_name || row.full_name || row.patient_app_id || row.app_id || "Patient");
      const isDraft = bucket === "draft_encounters";
      const context = isDraft ? "Open visit" : bucket === "open_orders" ? "Open order" :
        bucket === "today_patients" ? "Seen today" : String(row.description || bucket.replaceAll("_", " "));
      previews.push({ patientId, label, status: typeof row.status === "string" ? row.status : "", context, isDraft });
    }
  }

  return previews;
}

export async function DoctorWorkspace({
  supabase,
  facility,
  canViewQueue = false,
  email,
  aal,
}: {
  supabase: SupabaseClient;
  facility: { id: string; name: string; timezone?: string | null };
  canViewQueue?: boolean;
  email?: string | null;
  aal?: string | null;
}) {
  const [worklistRes, practitionersRes, analyticsRes] = await Promise.all([
    supabase.rpc("api_get_clinician_worklist", {
      p_organization_id: facility.id,
    }),
    supabase.rpc("api_list_facility_clinicians", { p_organization_id: facility.id }),
    supabase.rpc("api_get_role_analytics", {
      p_organization_id: facility.id,
      p_role_view: "doctor",
      p_days: 90,
    }),
  ]);

  const people = (Array.isArray(practitionersRes.data) ? practitionersRes.data : []) as { id: string }[];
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

  const appointmentsMap = new Map<string, Appointment>();
  for (const s of schedules) {
    if (s.error) continue;
    const list =
      (s.data as { appointments?: Appointment[] } | null)?.appointments ?? [];
    for (const a of list) appointmentsMap.set(a.id, a);
  }
  const appointments = [...appointmentsMap.values()];
  const scheduleUnavailable = practitionersRes.error || schedules.some((row) => row.error);
  const waitingRoom = appointments.filter((a) => a.status === "arrived").length;
  const todaysAppointments = appointments.filter(
    (a) => a.status === "booked" || a.status === "arrived",
  ).length;

  const payload = (worklistRes.data ?? {}) as Record<string, unknown>;
  const counts = (payload.counts ?? {}) as Record<string, number>;
  const allWorklistPatients = extractWorklistPatients(payload);
  const topPatients = allWorklistPatients.slice(0, 6);

  const worklistTotal =
    Object.values(counts).reduce(
      (sum, n) => sum + (Number.isFinite(n) ? Number(n) : 0),
      0,
    ) || allWorklistPatients.length;

  const pulseData = !analyticsRes.error
    ? extractRoleDailyBarData(analyticsRes.data, "signed", "drafts")
    : [];

  const kpis: KpiItem[] = [
    {
      label: "Worklist items",
      value: worklistRes.error ? "Unavailable" : worklistTotal,
      detail: "Visits, orders and patients on your list",
      href: "/worklist",
      tone: worklistTotal > 0 ? "accent" : "default",
    },
    {
      label: "Waiting room",
      value: scheduleUnavailable ? "Unavailable" : waitingRoom,
      detail: "Patients checked in and ready",
      href: canViewQueue ? "/queue" : undefined,
      tone: waitingRoom > 0 ? "warn" : "default",
    },
    {
      label: "Today's appointments",
      value: scheduleUnavailable ? "Unavailable" : todaysAppointments,
      detail: "Booked and arrived for today",
      href: "/schedule",
    },
  ];

  const actions: ActionCardItem[] = [
    {
      href: "/reception",
      title: "Find a patient",
      description: "Look up a national ID or scan a health card.",
    },
    {
      href: "/schedule",
      title: "View appointments",
      description: "See today’s appointments and open slots.",
    },
  ];

  return (
    <div className={styles.layout}>
      <MotionEnter delayMs={0}>
        <WorkspaceHeader
          eyebrow="Clinical workspace"
          title={facility.name}
          subtitle="Continue an open visit or find a patient."
          email={email}
          role="doctor"
          aal={aal}
          timezone={facility.timezone}
          primaryAction={{ label: "Open my worklist", href: "/worklist" }}
          analyticsHref="/dashboard?view=doctor"
        />
      </MotionEnter>

      <KpiGrid items={kpis} />

      {scheduleUnavailable && <Banner tone="warn">Today’s appointment totals are unavailable.</Banner>}
      {worklistRes.error && (
        <Banner tone="danger">{refusal(worklistRes.error.message)}</Banner>
      )}

      {!worklistRes.error && (
        <MotionEnter className={styles.work}>
          <WorkspaceListSection
            title="Visits and patients"
            count={allWorklistPatients.length}

            emptyMessage="No active patients are on your worklist right now."
          >
            {topPatients.map((patient) => (
              <QueueRow
                key={patient.patientId}
                title={patient.label}
                detail={patient.context}
                state={patient.status ? <StatusBadge status={patient.status} /> : undefined}
                href={`/patients/${patient.patientId}`}
                action={patient.isDraft ? "Continue visit" : "Open chart"}
              />
            ))}
          </WorkspaceListSection>
        </MotionEnter>
      )}

      <MotionEnter className={styles.tools}>
        <ActionGrid heading="Clinician actions" items={actions} />
      </MotionEnter>

      {pulseData.length > 0 && (
        <MotionEnter delayMs={120}>
          <WorkspaceAnalyticsPulse
            title="Visit activity"
            endDay={facilityDayOrdinal(facility.timezone)}
            description="Signed encounters compared against open in-progress drafts."
            ariaLabel="signed encounters and open drafts chart"
            dashboardHref="/dashboard?view=doctor"
            data={pulseData}
            series={[
              { key: "signed", label: "Signed encounters", tone: "accent" },
              { key: "drafts", label: "Open drafts", tone: "warn" },
            ]}
          />
        </MotionEnter>
      )}

      {analyticsRes.error && <p role="status" className="mt-6 text-sm text-ink-3">Activity trends are unavailable.</p>}
    </div>
  );
}
