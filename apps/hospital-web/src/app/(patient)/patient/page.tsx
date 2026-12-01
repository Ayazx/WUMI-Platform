import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  Download,
  Eye,
  FlaskConical,
  Pill,
  QrCode,
  ShieldCheck,
  UserPlus,
} from "lucide-react";
import { AnimatedCounter } from "@/components/charts/animated-counter";
import { type CarePlanRecord } from "@/components/care-plans-panel";
import { MotionEnter } from "@/components/motion/motion-enter";
import { PatientCarePlansCard } from "@/components/patient/patient-care-plans-card";
import {
  formatPatientFullName,
  readCachedPatientContext,
} from "@/components/patient/patient-data";
import {
  VitalsSwitcher,
  type PatientVitalsMap,
} from "@/components/patient/vitals-switcher";
import { Banner } from "@/components/ui/banner";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { refusal } from "@/lib/errors";
import { createServerSupabase } from "@/lib/supabase/server";

export const instant = false;

type AnalyticsPayload = {
  patient_id?: string;
  window_days?: number;
  summary?: {
    encounters_count?: number;
    active_medications_count?: number;
    released_lab_reports_count?: number;
    upcoming_appointments_count?: number;
    active_consents_count?: number;
    audited_reads_30d?: number;
  };
  vitals?: PatientVitalsMap;
  lab_trends?: {
    code: string;
    display: string;
    unit: string | null;
    ref_low: number | null;
    ref_high: number | null;
    points: { ts: string; value: number; interpretation: string | null }[];
  }[];
  privacy_pulse?: {
    posture?: string;
    active_facility_grants?: number;
    active_provider_grants?: number;
    pending_requests?: number;
    break_glass_events_90d?: number;
  };
};

type ConsentRow = {
  id: string;
  grantee_label: string | null;
  grantee_type: string;
  scope: string;
  category: string | null;
  status: string;
  created_at: string;
};

export default async function PatientInsightsPage({
  searchParams,
}: {
  searchParams: Promise<{ days?: string }>;
}) {
  const sp = await searchParams;
  const days = sp.days === "30" ? 30 : 90;

  const ctx = await readCachedPatientContext();
  const patient = ctx?.patient ?? null;
  const fullName = formatPatientFullName(patient, ctx?.email);

  const supabase = await createServerSupabase();

  const [analyticsRes, consentsRes, carePlansRes] = patient
    ? await Promise.all([
        supabase.rpc("api_get_patient_health_analytics", {
          p_patient_id: null,
          p_days: days,
        }),
        supabase.rpc("api_list_my_consents"),
        supabase.rpc("api_list_my_care_plans").then(
          (res) => (res.error ? { data: [] } : res),
          () => ({ data: [] }),
        ),
      ])
    : [
        { data: null, error: null },
        { data: [], error: null },
        { data: [] },
      ];

  const carePlans: CarePlanRecord[] = Array.isArray(carePlansRes.data)
    ? (carePlansRes.data as CarePlanRecord[])
    : [];

  const analytics = (analyticsRes.data ?? null) as AnalyticsPayload | null;
  const summary = analytics?.summary ?? {};
  const pulse = analytics?.privacy_pulse ?? {};
  const vitals = (analytics?.vitals ?? {}) as PatientVitalsMap;
  const labTrends = Array.isArray(analytics?.lab_trends)
    ? analytics!.lab_trends!
    : [];

  const consents = Array.isArray(consentsRes.data)
    ? (consentsRes.data as ConsentRow[])
    : [];
  const pendingRequests = consents.filter((c) => c.status === "proposed");

  const kpiCards = [
    {
      label: "Active Medications",
      value: Number(summary.active_medications_count ?? 0),
      detail: "Current clinician prescriptions",
      href: "/patient/medications",
      Icon: Pill,
      accentClass: "border-t-2 border-t-success",
    },
    {
      label: "Lab Reports",
      value: Number(summary.released_lab_reports_count ?? 0),
      detail: "Released diagnostic results",
      href: "/patient/reports",
      Icon: FlaskConical,
      accentClass: "border-t-2 border-t-tide",
    },
    {
      label: "Upcoming Visits",
      value: Number(summary.upcoming_appointments_count ?? 0),
      detail: "Confirmed appointments ahead",
      href: "/patient/appointments",
      Icon: Calendar,
      accentClass: "border-t-2 border-t-accent-ink",
    },
    {
      label: "Active Consents",
      value: Number(summary.active_consents_count ?? 0),
      detail:
        pendingRequests.length > 0
          ? `${pendingRequests.length} pending approval`
          : "Clinics & providers with access",
      href: "/patient/consents",
      Icon: ShieldCheck,
      accentClass:
        pendingRequests.length > 0
          ? "border-t-2 border-t-warn"
          : "border-t-2 border-t-line-strong",
    },
  ];

  const posture =
    pulse.posture === "open" || patient?.record_sharing_posture === "open"
      ? "open"
      : "private";
  const breakGlassCount = Number(pulse.break_glass_events_90d ?? 0);

  return (
    <div className="space-y-8">
      <PageHeader
        kicker="Patient Health Overview"
        title={`Welcome back, ${fullName}`}
        subtitle="Your longitudinal vital trends, care summary, and consent posture — all governed by your personal Wumi Health vault."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/patient/card"
              className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] bg-accent px-3.5 py-2 text-xs font-semibold text-accent-fg shadow-[var(--lift-sm)] transition-colors hover:bg-accent-hover"
            >
              <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Show QR Health Card</span>
            </Link>
            <Link
              href="/patient/appointments"
              className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-line-strong bg-raised px-3.5 py-2 text-xs font-semibold text-ink shadow-[var(--lift-sm)] transition-colors hover:bg-hover"
            >
              <Calendar className="h-3.5 w-3.5 text-tide" aria-hidden="true" />
              <span>Book Appointment</span>
            </Link>
          </div>
        }
      />

      {!patient && (
        <MotionEnter>
          <SectionCard
            title="Finish setting up your patient record"
            description="Add your identity details or redeem a walk-in clinic claim code to activate your QR Health Card and longitudinal timeline."
            action={
              <Link
                href="/patient/profile"
                className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] bg-accent px-3.5 py-2 text-xs font-semibold text-accent-fg hover:bg-accent-hover"
              >
                <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Complete profile</span>
              </Link>
            }
          >
            <p className="text-sm leading-relaxed text-ink-2">
              Your account is signed in, but no patient record is linked yet. Save your
              demographics or claim an existing clinic record on the Profile &amp; Claim
              screen.
            </p>
          </SectionCard>
        </MotionEnter>
      )}

      {analyticsRes.error && (
        <Banner tone="warn">{refusal(analyticsRes.error.message)}</Banner>
      )}

      {breakGlassCount > 0 && (
        <Banner tone="danger">
          Emergency break-glass access was used {breakGlassCount}{" "}
          {breakGlassCount === 1 ? "time" : "times"} in the last 90 days.{" "}
          <Link
            href="/patient/access-history?type=emergency"
            className="font-semibold underline underline-offset-4"
          >
            Review audit receipt
          </Link>
        </Banner>
      )}

      {pendingRequests.length > 0 && (
        <Banner tone="warn">
          You have {pendingRequests.length} pending record access{" "}
          {pendingRequests.length === 1 ? "request" : "requests"} awaiting your decision.{" "}
          <Link
            href="/patient/consents"
            className="font-semibold underline underline-offset-4"
          >
            Review requests
          </Link>
        </Banner>
      )}

      {/* 4 AnimatedCounter KPI cards */}
      <MotionEnter delayMs={40}>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {kpiCards.map((card) => {
            const Icon = card.Icon;
            return (
              <Link
                key={card.label}
                href={card.href}
                className={`group rounded-[var(--radius-md)] border border-line bg-raised p-5 shadow-[var(--lift-sm)] transition-colors hover:border-line-strong hover:bg-hover ${card.accentClass}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-medium text-ink-3">{card.label}</p>
                  <Icon
                    className="h-4 w-4 text-ink-4 transition-colors group-hover:text-accent-ink"
                    aria-hidden="true"
                  />
                </div>
                <p className="mt-2.5 text-3xl font-semibold tracking-tight text-ink tabular-nums">
                  <AnimatedCounter value={card.value} />
                </p>
                <p className="mt-1.5 text-xs text-ink-4">{card.detail}</p>
              </Link>
            );
          })}
        </div>
      </MotionEnter>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Vital Trends Interactive Chart */}
        <MotionEnter delayMs={80} className="lg:col-span-2">
          <SectionCard
            title="Vital trends"
            titleId="vital-trends-heading"
            description={`Clinical vitals recorded across participating facilities over the past ${days} days.`}
            action={
              <div
                role="group"
                aria-label="Vital trend timeframe"
                className="inline-flex items-center rounded-[var(--radius-sm)] border border-line-strong bg-sunken p-0.5"
              >
                {([30, 90] as const).map((windowOpt) => {
                  const active = days === windowOpt;
                  return (
                    <Link
                      key={windowOpt}
                      href={`/patient?days=${windowOpt}`}
                      aria-current={active ? "page" : undefined}
                      className={`rounded-[calc(var(--radius-sm)-2px)] px-2.5 py-1 font-mono text-[11px] font-semibold tabular-nums transition-colors ${
                        active
                          ? "bg-accent text-accent-fg shadow-[var(--lift-sm)]"
                          : "text-ink-3 hover:text-ink"
                      }`}
                    >
                      {windowOpt}D
                    </Link>
                  );
                })}
              </div>
            }
          >
            <VitalsSwitcher vitals={vitals} days={days} />
          </SectionCard>
        </MotionEnter>

        {/* Privacy Pulse & Quick Actions */}
        <div className="space-y-6">
          <MotionEnter delayMs={120}>
            <SectionCard
              title="Privacy pulse"
              titleId="privacy-pulse-heading"
              description="Live visibility over who can read your chart."
              action={
                <Link
                  href="/patient/consents"
                  className="text-xs font-medium text-accent-ink hover:underline"
                >
                  Manage
                </Link>
              }
            >
              <div className="space-y-3 text-xs">
                <div className="flex items-center justify-between gap-2 rounded-[var(--radius-sm)] border border-line bg-sunken/50 px-3 py-2.5">
                  <span className="text-ink-3">Sharing posture</span>
                  <span
                    className={`rounded-[var(--radius-sm)] border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.08em] ${
                      posture === "open"
                        ? "border-warn/40 bg-warn-surface text-warn"
                        : "border-success/35 bg-success-surface text-success"
                    }`}
                  >
                    {posture === "open" ? "Open Network" : "Private Vault"}
                  </span>
                </div>

                <dl className="divide-y divide-line rounded-[var(--radius-sm)] border border-line bg-sunken/30">
                  <div className="flex items-center justify-between px-3 py-2">
                    <dt className="text-ink-3">Active facility grants</dt>
                    <dd className="font-mono font-semibold tabular-nums text-ink">
                      {Number(pulse.active_facility_grants ?? 0)}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between px-3 py-2">
                    <dt className="text-ink-3">Active clinician grants</dt>
                    <dd className="font-mono font-semibold tabular-nums text-ink">
                      {Number(pulse.active_provider_grants ?? 0)}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between px-3 py-2">
                    <dt className="text-ink-3">Pending requests</dt>
                    <dd className="font-mono font-semibold tabular-nums text-ink">
                      {Number(pulse.pending_requests ?? pendingRequests.length)}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between px-3 py-2">
                    <dt className="text-ink-3">Audited reads (30d)</dt>
                    <dd className="font-mono font-semibold tabular-nums text-ink">
                      {Number(summary.audited_reads_30d ?? 0)}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between px-3 py-2">
                    <dt className="text-ink-3">Emergency overrides (90d)</dt>
                    <dd
                      className={`font-mono font-semibold tabular-nums ${
                        breakGlassCount > 0 ? "text-danger" : "text-ink"
                      }`}
                    >
                      {breakGlassCount}
                    </dd>
                  </div>
                </dl>

                <Link
                  href="/patient/access-history"
                  className="inline-flex w-full items-center justify-between rounded-[var(--radius-sm)] border border-line-strong bg-surface px-3 py-2 text-xs font-medium text-ink-2 transition-colors hover:bg-hover hover:text-ink"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <Eye className="h-3.5 w-3.5 text-tide" aria-hidden="true" />
                    <span>Inspect access audit log</span>
                  </span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>
            </SectionCard>
          </MotionEnter>

          <MotionEnter delayMs={160}>
            <SectionCard
              title="Quick actions"
              titleId="quick-actions-heading"
              description="Common patient controls."
            >
              <div className="grid gap-2">
                <Link
                  href="/patient/card"
                  className="flex items-center justify-between rounded-[var(--radius-sm)] border border-line bg-sunken/50 px-3 py-2.5 text-xs font-medium text-ink transition-colors hover:border-line-strong hover:bg-hover"
                >
                  <span className="inline-flex items-center gap-2">
                    <QrCode className="h-4 w-4 text-accent-ink" aria-hidden="true" />
                    <span>Show QR Health Card</span>
                  </span>
                  <ArrowRight className="h-3.5 w-3.5 text-ink-3" aria-hidden="true" />
                </Link>
                <Link
                  href="/patient/appointments"
                  className="flex items-center justify-between rounded-[var(--radius-sm)] border border-line bg-sunken/50 px-3 py-2.5 text-xs font-medium text-ink transition-colors hover:border-line-strong hover:bg-hover"
                >
                  <span className="inline-flex items-center gap-2">
                    <Calendar className="h-4 w-4 text-tide" aria-hidden="true" />
                    <span>Book Appointment</span>
                  </span>
                  <ArrowRight className="h-3.5 w-3.5 text-ink-3" aria-hidden="true" />
                </Link>
                <Link
                  href="/patient/consents"
                  className="flex items-center justify-between rounded-[var(--radius-sm)] border border-line bg-sunken/50 px-3 py-2.5 text-xs font-medium text-ink transition-colors hover:border-line-strong hover:bg-hover"
                >
                  <span className="inline-flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 text-success" aria-hidden="true" />
                    <span>Manage Consents</span>
                  </span>
                  <ArrowRight className="h-3.5 w-3.5 text-ink-3" aria-hidden="true" />
                </Link>
                {patient && (
                  <a
                    href="/api/patients/me/export"
                    download="wumi-health-record-fhir.json"
                    className="flex items-center justify-between rounded-[var(--radius-sm)] border border-line bg-sunken/50 px-3 py-2.5 text-xs font-medium text-ink transition-colors hover:border-line-strong hover:bg-hover"
                  >
                    <span className="inline-flex items-center gap-2">
                      <Download className="h-4 w-4 text-ink-3" aria-hidden="true" />
                      <span>Download FHIR R4 Record</span>
                    </span>
                    <ArrowRight className="h-3.5 w-3.5 text-ink-3" aria-hidden="true" />
                  </a>
                )}
              </div>
            </SectionCard>
          </MotionEnter>
        </div>
      </div>

      {/* Active Chronic Care Plans & Goals */}
      {patient && <PatientCarePlansCard plans={carePlans} />}

      {/* Recent Lab Marker Highlights */}
      <MotionEnter delayMs={200}>
        <SectionCard
          title="Recent lab markers"
          titleId="recent-labs-heading"
          description="Latest quantitative analytes released to your record."
          action={
            <Link
              href="/patient/reports"
              className="text-xs font-medium text-accent-ink hover:underline"
            >
              All lab reports
            </Link>
          }
          noPadding={labTrends.length === 0}
        >
          {labTrends.length === 0 ? (
            <EmptyState
              icon={<FlaskConical className="h-5 w-5" aria-hidden="true" />}
              title="No quantitative lab markers in this window"
              description="Once a participating laboratory releases finalized results, key analytes and reference ranges will appear here."
              actionHref="/patient/reports"
              actionLabel="View lab reports"
            />
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {labTrends.slice(0, 6).map((marker) => {
                const latestPt = marker.points[marker.points.length - 1];
                const interp = (latestPt?.interpretation ?? "normal").toLowerCase();
                const isFlagged =
                  interp === "high" || interp === "low" || interp === "critical";
                return (
                  <div
                    key={`${marker.code}-${marker.unit ?? ""}`}
                    className="rounded-[var(--radius-sm)] border border-line bg-sunken/45 p-3.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-xs font-semibold text-ink">{marker.display}</p>
                      {isFlagged && (
                        <span
                          className={`inline-flex items-center gap-1 rounded-[var(--radius-sm)] border px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase ${
                            interp === "critical"
                              ? "border-danger/40 bg-danger-surface text-danger"
                              : "border-warn/40 bg-warn-surface text-warn"
                          }`}
                        >
                          <AlertTriangle className="h-2.5 w-2.5" aria-hidden="true" />
                          <span>{interp}</span>
                        </span>
                      )}
                    </div>
                    <p className="mt-2 font-mono text-xl font-semibold tabular-nums text-ink">
                      {latestPt ? latestPt.value : "—"}
                      {marker.unit && (
                        <span className="ml-1 text-xs font-normal text-ink-3">
                          {marker.unit}
                        </span>
                      )}
                    </p>
                    <p className="mt-1 font-mono text-[11px] tabular-nums text-ink-3">
                      {marker.ref_low != null && marker.ref_high != null
                        ? `Ref ${marker.ref_low}–${marker.ref_high}${marker.unit ? ` ${marker.unit}` : ""}`
                        : `${marker.points.length} ${marker.points.length === 1 ? "reading" : "readings"}`}
                    </p>
                  </div>
                );
              })}
            </div>
          )}
        </SectionCard>
      </MotionEnter>
    </div>
  );
}
