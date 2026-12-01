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

const localTime = (iso: string | null) => (iso ? iso.slice(11, 16) : "—");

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
        p_days: 14,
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
    (a.start_time ?? "") < (b.start_time ?? "") ? -1 : 1,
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
    if (!match) return "Provider";
    return match.family_name || match.given_name || "Provider";
  };

  const pulseData = !analyticsRes.error
    ? extractRoleDailyBarData(analyticsRes.data, "arrived", "total")
    : [];

  const kpis: KpiItem[] = [
    {
      label: "Waiting room",
      value: waitingCount,
      detail: "Patients arrived & checked in",
      href: "/queue",
      tone: waitingCount > 0 ? "warn" : "default",
    },
    {
      label: "Booked today",
      value: bookedCount,
      detail: "Expected arrivals remaining",
      href: "/schedule",
      tone: "accent",
    },
    {
      label: "Completed today",
      value: completedCount,
      detail: "Visits fulfilled on today's board",
      href: "/queue",
    },
  ];

  const actions: ActionCardItem[] = [
    {
      href: "/reception/register",
      title: "Register walk-in patient",
      description: "Create a CNIC-anchored record and issue a patient card.",
      emphasis: "primary",
    },
    {
      href: "/queue",
      title: "Open Front Desk Queue",
      description: "Check in arrivals, track wait times, and manage no-shows.",
    },
    {
      href: "/schedule",
      title: "Book Appointment",
      description: "Schedule a visit against an active provider slot.",
    },
    {
      href: "/reception",
      title: "Patient Lookup (CNIC / QR)",
      description:
        "Find an existing patient by CNIC, phone, or QR card token.",
    },
    {
      href: "/worklist",
      title: "Clinical Worklist",
      description:
        "Review active triage and clinical handoffs for your shift.",
    },
    {
      href: "/dashboard?view=front_desk",
      title: "Open Analytics Dashboard",
      description:
        "Inspect 14-day arrivals, peak clinic hours, no-show rates, and claim redemptions.",
    },
  ];

  return (
    <div>
      <MotionEnter delayMs={0}>
        <WorkspaceHeader
          eyebrow="Front Desk & Triage Hub"
          title={facility.name}
          subtitle="Check-in, walk-in registration, and live waiting room flow."
          email={email}
          role="nurse"
          aal={aal}
          timezone={facility.timezone}
          analyticsHref="/dashboard?view=front_desk"
        />
      </MotionEnter>

      {(practitionersError || scheduleError) && (
        <Banner tone="danger">
          {refusal(practitionersError?.message ?? scheduleError?.message)}
        </Banner>
      )}

      <MotionEnter delayMs={50}>
        <KpiGrid items={kpis} />
      </MotionEnter>

      {pulseData.length > 0 && (
        <MotionEnter delayMs={90}>
          <WorkspaceAnalyticsPulse
            title="14-Day Front Desk Arrival Flow"
            description="Daily check-ins and fulfilled visits compared against booked appointments."
            ariaLabel="14-day front desk arrivals and total booked appointments chart"
            dashboardHref="/dashboard?view=front_desk"
            data={pulseData}
            series={[
              { key: "arrived", label: "Arrivals & check-ins", tone: "accent" },
              { key: "total", label: "Total booked", tone: "tide" },
            ]}
          />
        </MotionEnter>
      )}

      <MotionEnter delayMs={130}>
        <ActionGrid heading="Front desk actions" items={actions} />
      </MotionEnter>

      <MotionEnter delayMs={170}>
        <WorkspaceListSection
          title="Waiting & upcoming today"
          count={activeQueue.length}
          actionHref="/queue"
          actionLabel="Open Front Desk Queue"
          emptyMessage="No patients are currently waiting or booked on today's board."
        >
          {activeQueue.map((appt) => (
            <li
              key={appt.id}
              className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm transition-colors hover:bg-hover/40"
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs tabular-nums text-ink-3">
                    {localTime(appt.start_time_local ?? appt.start_time)}
                  </span>
                  <Link
                    href={`/patients/${appt.patient_id}`}
                    className="truncate font-medium text-ink hover:text-accent-ink hover:underline"
                  >
                    {labelFor(appt.id)}
                  </Link>
                  <StatusBadge status={appt.status} />
                </div>
                <p className="mt-0.5 truncate text-xs text-ink-3">
                  Dr. {providerName(appt.practitioner_id)}
                  {appt.description ? ` · ${appt.description}` : ""}
                </p>
              </div>
              <Link
                href="/queue"
                className="shrink-0 text-xs font-medium text-accent-ink hover:underline"
              >
                Manage in queue →
              </Link>
            </li>
          ))}
        </WorkspaceListSection>
      </MotionEnter>
    </div>
  );
}
