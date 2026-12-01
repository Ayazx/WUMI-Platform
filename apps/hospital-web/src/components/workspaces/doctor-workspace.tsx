import Link from "next/link";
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
  extractRoleDailyBarData,
  type ActionCardItem,
  type KpiItem,
} from "./workspace-ui";

type WorklistRow = Record<string, unknown>;

type WorklistPatientPreview = {
  patientId: string;
  label: string;
  status: string;
  context: string;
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

  for (const [bucket, value] of Object.entries(payload)) {
    if (!Array.isArray(value)) continue;
    for (const raw of value) {
      if (!raw || typeof raw !== "object") continue;
      const row = raw as WorklistRow;
      const patientId =
        typeof row.patient_id === "string" && row.patient_id.length > 0
          ? row.patient_id
          : null;
      if (!patientId || seen.has(patientId)) continue;
      seen.add(patientId);

      const label =
        (typeof row.patient_label === "string" && row.patient_label) ||
        (typeof row.patient_name === "string" && row.patient_name) ||
        (typeof row.full_name === "string" && row.full_name) ||
        (typeof row.patient_app_id === "string" && row.patient_app_id) ||
        `Patient ${patientId.slice(0, 8)}`;

      const status =
        typeof row.status === "string" && row.status.length > 0
          ? row.status
          : bucket.replace(/_/g, " ");

      const detailParts: string[] = [];
      if (typeof row.description === "string" && row.description) {
        detailParts.push(row.description);
      } else if (
        typeof row.chief_complaint === "string" &&
        row.chief_complaint
      ) {
        detailParts.push(row.chief_complaint);
      } else {
        detailParts.push(bucket.replace(/_/g, " "));
      }

      previews.push({
        patientId,
        label,
        status,
        context: detailParts.join(" · "),
      });
    }
  }

  return previews;
}

export async function DoctorWorkspace({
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
  const [worklistRes, practitionersRes, analyticsRes] = await Promise.all([
    supabase.rpc("api_get_clinician_worklist", {
      p_organization_id: facility.id,
    }),
    supabase.from("practitioners").select("id").eq("active", true),
    supabase.rpc("api_get_role_analytics", {
      p_organization_id: facility.id,
      p_role_view: "doctor",
      p_days: 14,
    }),
  ]);

  const people = (practitionersRes.data ?? []) as { id: string }[];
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
      label: "Active worklist",
      value: worklistTotal,
      detail: "Patients & open items waiting on you",
      href: "/worklist",
      tone: worklistTotal > 0 ? "accent" : "default",
    },
    {
      label: "Waiting room",
      value: waitingRoom,
      detail: "Patients checked in and ready",
      href: "/schedule",
      tone: waitingRoom > 0 ? "warn" : "default",
    },
    {
      label: "Today's appointments",
      value: todaysAppointments,
      detail: "Booked and arrived for today",
      href: "/schedule",
    },
  ];

  const actions: ActionCardItem[] = [
    {
      href: "/worklist",
      title: "Open My Worklist",
      description:
        "Review open encounters, pending notes, active patients, and your provider QR badge.",
      emphasis: "primary",
    },
    {
      href: "/reception",
      title: "Search Patient (CNIC / QR)",
      description: "Look up any consented patient chart by CNIC or QR card.",
    },
    {
      href: "/schedule",
      title: "View Schedule",
      description: "Inspect today's clinic slots and upcoming appointments.",
    },
    {
      href: "/dashboard?view=doctor",
      title: "Open Analytics Dashboard",
      description:
        "Inspect 14-day signed encounters, ICD-10 case mix, lab orders, and Rx velocity.",
    },
  ];

  return (
    <div>
      <MotionEnter delayMs={0}>
        <WorkspaceHeader
          eyebrow="Clinician Desk"
          title={facility.name}
          subtitle="Active patient worklist, longitudinal charts, orders, and e-prescribing."
          email={email}
          role="doctor"
          aal={aal}
          timezone={facility.timezone}
          analyticsHref="/dashboard?view=doctor"
        />
      </MotionEnter>

      {worklistRes.error && (
        <Banner tone="danger">{refusal(worklistRes.error.message)}</Banner>
      )}

      <MotionEnter delayMs={50}>
        <KpiGrid items={kpis} />
      </MotionEnter>

      {pulseData.length > 0 && (
        <MotionEnter delayMs={90}>
          <WorkspaceAnalyticsPulse
            title="14-Day Clinical Practice Pulse"
            description="Signed encounters compared against open in-progress drafts."
            ariaLabel="14-day signed encounters and open drafts chart"
            dashboardHref="/dashboard?view=doctor"
            data={pulseData}
            series={[
              { key: "signed", label: "Signed encounters", tone: "accent" },
              { key: "drafts", label: "Open drafts", tone: "warn" },
            ]}
          />
        </MotionEnter>
      )}

      <MotionEnter delayMs={130}>
        <ActionGrid heading="Clinician actions" items={actions} />
      </MotionEnter>

      <MotionEnter delayMs={170}>
        <WorkspaceListSection
          title="Active worklist patients"
          count={topPatients.length}
          actionHref="/worklist"
          actionLabel="Open full worklist"
          emptyMessage="No active patients are on your worklist right now."
        >
          {topPatients.map((patient) => (
            <li
              key={patient.patientId}
              className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm transition-colors hover:bg-hover/40"
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    href={`/patients/${patient.patientId}`}
                    className="truncate font-medium text-ink hover:text-accent-ink hover:underline"
                  >
                    {patient.label}
                  </Link>
                  <StatusBadge status={patient.status} />
                </div>
                <p className="mt-0.5 truncate text-xs text-ink-3">
                  {patient.context}
                </p>
              </div>
              <Link
                href={`/patients/${patient.patientId}`}
                className="shrink-0 rounded-[var(--radius-sm)] border border-line-strong px-2.5 py-1 text-xs font-medium text-accent-ink transition-colors hover:bg-surface"
              >
                Open chart →
              </Link>
            </li>
          ))}
        </WorkspaceListSection>
      </MotionEnter>
    </div>
  );
}
