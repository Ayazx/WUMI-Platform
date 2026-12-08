import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  Eye,
  FlaskConical,
  Pill,
  ShieldCheck,
} from "lucide-react";
import { NextVisit, readNextVisit } from "@/components/patient/next-visit";
import { type CarePlanRecord } from "@/components/care-plans-panel";
import { MotionEnter } from "@/components/motion/motion-enter";
import { OnboardingCard } from "@/components/patient/onboarding-card";
import { PatientCarePlansCard } from "@/components/patient/patient-care-plans-card";
import {
  formatPatientFullName,
  readCachedMyConsents,
  readCachedPatientContext,
} from "@/components/patient/patient-data";
import {
  VitalsSwitcher,
  type PatientVitalsMap,
} from "@/components/patient/vitals-switcher";
import { Banner } from "@/components/ui/banner";
import { EmptyState } from "@/components/ui/empty-state";
import { SectionCard } from "@/components/ui/section-card";
import { onboardingCard } from "@/lib/patient-onboarding.mjs";
import { readOnboardingState } from "@/lib/patient-onboarding-state";
import { STATUS_COPY } from "@/lib/practitioner-onboarding";
import { readOnboarding } from "@/app/(onboarding)/practice/setup/data";
import { createServerSupabase } from "@/lib/supabase/server";
import { loadIntake } from "./health-history/intake-data";
import { IntakeHighlights } from "./health-history/intake-views";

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
  searchParams: Promise<{ days?: string; ok?: string }>;
}) {
  const sp = await searchParams;
  const windows = [7, 14, 30, 90] as const;
  const days = windows.find((window) => String(window) === sp.days) ?? 90;

  const ctx = await readCachedPatientContext();
  const patient = ctx?.patient ?? null;
  const fullName = formatPatientFullName(patient, ctx?.accountName ?? ctx?.email);

  const supabase = await createServerSupabase();
  const setupCard = ctx?.error ? null : onboardingCard(await readOnboardingState(supabase));
  // wave13:integration: a doctor or dentist who applied from /join lands here after sign-in; point them back to their practice.
  const practice = (await readOnboarding(supabase)).data;
  const practiceCopy = practice?.eligible ? STATUS_COPY[practice.status] : undefined;

  const [analyticsRes, consentsRes, carePlansRes, nextVisit, latestReportRes, intakeRes] = patient
    ? await Promise.all([
        supabase.rpc("api_get_patient_health_analytics", {
          p_patient_id: null,
          p_days: days,
        }),
        readCachedMyConsents(),
        supabase.rpc("api_list_my_care_plans").then(
          (res) => (res.error ? { data: null } : res),
          () => ({ data: null }),
        ),
        readNextVisit(supabase, patient.id),
        supabase.from("diagnostic_reports").select("id, code_display, issued_at")
          .eq("patient_id", patient.id).in("status", ["final", "amended", "corrected", "appended"])
          .order("issued_at", { ascending: false, nullsFirst: false }).limit(1),
        loadIntake(supabase, { patientId: null }),
      ])
    : [{ data: null, error: null }, { data: [], error: null }, { data: [] }, null, {data: [], error: null}, null];
  const intake = intakeRes?.intake ?? null;
  const intakeStarted = intake?.sections.some((s) => s.status !== "not_started") ?? false;

  const carePlans: CarePlanRecord[] = Array.isArray(carePlansRes.data)
    ? (carePlansRes.data as CarePlanRecord[])
    : [];

  const rawAnalytics = analyticsRes.data;
  const analytics = rawAnalytics && typeof rawAnalytics === "object" && !Array.isArray(rawAnalytics)
    ? rawAnalytics as AnalyticsPayload : null;
  const reportedDays = analytics?.window_days ?? days;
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

  const lastReport = latestReportRes.data?.[0];
  const destinations = [
    { label: "Upcoming visits", detail: "Appointments and booking", count: summary.upcoming_appointments_count, href: "/patient/appointments", Icon: Calendar },
    { label: "Current medicines", detail: "Prescriptions and refills", count: summary.active_medications_count, href: "/patient/medications", Icon: Pill },
    { label: "Lab Reports", detail: lastReport?.code_display || "Released test results", count: summary.released_lab_reports_count, href: "/patient/reports", Icon: FlaskConical },
    { label: "Sharing permissions", detail: "People and clinics with access", count: summary.active_consents_count, href: "/patient/consents", Icon: ShieldCheck },
  ];
  const posture = pulse.posture ?? patient?.record_sharing_posture;
  const breakGlassCount = Number(pulse.break_glass_events_90d ?? 0);

  return (
    <div className="space-y-8">
      <header className="border-b border-line pb-5">
        <h1 className="font-serif text-3xl leading-tight text-ink sm:text-4xl">Your health overview</h1>
        {patient && <p className="mt-1 text-sm text-ink-2">{fullName}</p>}
      </header>

      {sp.ok === "record_linked" && (
        <Banner>Your clinic record is now linked to your account.</Banner>
      )}

      {setupCard && (
        <MotionEnter>
          <OnboardingCard {...setupCard} />
        </MotionEnter>
      )}

      {practiceCopy && (
        <SectionCard title="Your practice" titleId="your-practice-heading">
          <div className="space-y-3">
            <p className="text-sm font-semibold text-ink">{practiceCopy.title}</p>
            <p className="text-sm text-ink-2">{practiceCopy.body}</p>
            <Link
              href="/practice/setup"
              className="inline-flex min-h-11 items-center rounded-[var(--radius-sm)] border border-line-strong bg-surface px-4 text-sm font-semibold text-ink transition-colors hover:bg-hover"
            >
              Open Your practice
            </Link>
          </div>
        </SectionCard>
      )}

      {breakGlassCount > 0 && (
        <Banner tone="danger">
          Emergency access was used {breakGlassCount}{" "}
          {breakGlassCount === 1 ? "time" : "times"} in the last 90 days.{" "}
          <Link
            href="/patient/access-history?type=emergency"
            className="font-semibold underline underline-offset-4"
          >
            See who accessed your record
          </Link>
        </Banner>
      )}

      {pendingRequests.length > 0 && (
        <Banner tone="warn">
          You have {pendingRequests.length} pending record access{" "}
          {pendingRequests.length === 1 ? "request" : "requests"} awaiting your
          decision.{" "}
          <Link
            href="/patient/consents"
            className="font-semibold underline underline-offset-4"
          >
            Review requests
          </Link>
        </Banner>
      )}

      {consentsRes.error && (
        <Banner tone="warn">
          Your access requests could not be loaded.{" "}
          <Link href="/patient/consents" className="underline">
            Open record sharing
          </Link>
        </Banner>
      )}
      {patient && nextVisit && (
        <div className="grid items-stretch gap-4 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
          <NextVisit {...nextVisit} />
          <section aria-labelledby="care-heading" className="min-w-0 rounded-[var(--radius-lg)] border border-line bg-raised p-4 sm:px-5">
            <h2 id="care-heading" className="mb-1 text-base font-semibold">Your care</h2>
            <ul className="divide-y divide-line">
              {destinations.map(({label, detail, count, href, Icon}) => (
                <li key={href}><Link href={href} className="group flex min-h-12 items-center gap-3 rounded-[var(--radius-sm)] py-2 text-ink hover:bg-hover">
                  <Icon aria-hidden="true" className="size-4 shrink-0 text-accent-ink" />
                  <span className="min-w-0 flex-1"><span className="block text-sm font-semibold">{label}</span>
                    <span className="block break-words text-xs text-ink-3">{detail}</span></span>
                  {typeof count === "number" && <span className="tabular-nums text-sm font-semibold">{count}</span>}
                  <ArrowRight aria-hidden="true" className="size-4 shrink-0 text-ink-3" />
                </Link></li>
              ))}
            </ul>
          </section>
        </div>
      )}
      {intake && (
        <SectionCard
          title="Your medical profile"
          titleId="medical-profile-summary-heading"
          description={intakeStarted ? "Reported by you. A clinician confirms it at your visit." : "Tell your care team about allergies, medicines and past illness."}
          action={
            <Link href="/patient/profile?section=medical" className="inline-flex min-h-11 items-center text-xs font-medium text-accent-ink hover:underline">
              {intakeStarted ? "View and edit" : "Set it up"}
            </Link>
          }
        >
          <IntakeHighlights intake={intake} />
        </SectionCard>
      )}
      {patient && (!analytics || analyticsRes.error) && <SectionCard title="Vital trends" titleId="vital-trends-heading">
        <p className="text-sm text-ink-2">Vital trends are unavailable at the moment. You can still review your visits and released reports.</p>
        <Link className="mt-3 inline-flex min-h-10 items-center text-sm font-semibold text-accent-ink underline-offset-4 hover:underline" href="/patient/records">View my records</Link>
      </SectionCard>}
      {patient && analytics && !analyticsRes.error && (
        <>
          <div className="grid gap-6 lg:grid-cols-3">
            {/* Vital Trends Interactive Chart */}
            <MotionEnter delayMs={80} className="lg:col-span-2">
              <SectionCard
                title="Vital trends"
                titleId="vital-trends-heading"
                description={`Measurements your care team recorded over the past ${reportedDays} days.`}
                action={
                  <div
                    role="group"
                    aria-label="Vital trend timeframe"
                    className="inline-flex items-center rounded-[var(--radius-sm)] border border-line-strong bg-sunken p-0.5"
                  >
                    {windows.map((windowOpt) => {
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
                <VitalsSwitcher vitals={vitals} days={reportedDays} />
              </SectionCard>
            </MotionEnter>

            {/* Privacy Pulse & Quick Actions */}
            <div className="space-y-6">
              <MotionEnter delayMs={120}>
                <SectionCard
                  title="Record sharing"
                  titleId="privacy-pulse-heading"
                  description="Review who can see your records."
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
                      <span className="text-ink-3">Sharing setting</span>
                      <span
                        className={`rounded-[var(--radius-sm)] border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.08em] ${
                          posture === "open"
                            ? "border-warn/40 bg-warn-surface text-warn"
                             : posture === "private" ? "border-success/35 bg-success-surface text-success" : "border-line bg-surface text-ink-3"
                        }`}
                      >
                        {posture === "open" ? "Open network" : posture === "private" ? "Private" : "Unavailable"}
                      </span>
                    </div>

                    <dl className="divide-y divide-line rounded-[var(--radius-sm)] border border-line bg-sunken/30">
                      <div className="flex items-center justify-between px-3 py-2">
                        <dt className="text-ink-3">Clinics with access</dt>
                        <dd className="font-mono font-semibold tabular-nums text-ink">
                          {pulse.active_facility_grants ?? "Unavailable"}
                        </dd>
                      </div>
                      <div className="flex items-center justify-between px-3 py-2">
                        <dt className="text-ink-3">Clinicians with access</dt>
                        <dd className="font-mono font-semibold tabular-nums text-ink">
                          {pulse.active_provider_grants ?? "Unavailable"}
                        </dd>
                      </div>
                      <div className="flex items-center justify-between px-3 py-2">
                        <dt className="text-ink-3">Pending requests</dt>
                        <dd className="font-mono font-semibold tabular-nums text-ink">
                          {pulse.pending_requests ??
                            (consentsRes.error
                              ? "Unavailable"
                              : pendingRequests.length)}
                        </dd>
                      </div>
                      <div className="flex items-center justify-between px-3 py-2">
                        <dt className="text-ink-3">Record views in 30 days</dt>
                        <dd className="font-mono font-semibold tabular-nums text-ink">
                          {summary.audited_reads_30d ?? "Unavailable"}
                        </dd>
                      </div>
                      <div className="flex items-center justify-between px-3 py-2">
                        <dt className="text-ink-3">
                          Emergency access in 90 days
                        </dt>
                        <dd
                          className={`font-mono font-semibold tabular-nums ${
                            breakGlassCount > 0 ? "text-danger" : "text-ink"
                          }`}
                        >
                          {pulse.break_glass_events_90d ?? "Unavailable"}
                        </dd>
                      </div>
                    </dl>

                    <Link
                      href="/patient/access-history"
                      className="inline-flex w-full items-center justify-between rounded-[var(--radius-sm)] border border-line-strong bg-surface px-3 py-2 text-xs font-medium text-ink-2 transition-colors hover:bg-hover hover:text-ink"
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <Eye
                          className="h-3.5 w-3.5 text-tide"
                          aria-hidden="true"
                        />
                        <span>Who viewed my record</span>
                      </span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  </div>
                </SectionCard>
              </MotionEnter>
            </div>
          </div>

          {/* Recent Lab Marker Highlights */}
          <MotionEnter delayMs={200}>
            <SectionCard
              title="Recent lab results"
              titleId="recent-labs-heading"
              description="Your most recent released measurements."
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
                  title="No measurements in this period"
                  description="Once a participating laboratory releases finalized results, key analytes and reference ranges will appear here."
                  actionHref="/patient/reports"
                  actionLabel="View lab reports"
                />
              ) : (
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {labTrends.slice(0, 6).map((marker) => {
                    const latestPt = marker.points[marker.points.length - 1];
                    const interp = (
                      latestPt?.interpretation ?? "normal"
                    ).toLowerCase();
                    const isFlagged =
                      interp === "high" ||
                      interp === "low" ||
                      interp === "critical";
                    return (
                      <div
                        key={`${marker.code}-${marker.unit ?? ""}`}
                        className="rounded-[var(--radius-sm)] border border-line bg-sunken/45 p-3.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-xs font-semibold text-ink">
                            {marker.display}
                          </p>
                          {isFlagged && (
                            <span
                              className={`inline-flex items-center gap-1 rounded-[var(--radius-sm)] border px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase ${
                                interp === "critical"
                                  ? "border-danger/40 bg-danger-surface text-danger"
                                  : "border-warn/40 bg-warn-surface text-warn"
                              }`}
                            >
                              <AlertTriangle
                                className="h-2.5 w-2.5"
                                aria-hidden="true"
                              />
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
        </>
      )}
      {patient &&
        (carePlansRes.data == null ? (
          <Banner tone="warn">Your care plans could not be loaded.</Banner>
        ) : (
          <PatientCarePlansCard plans={carePlans} />
        ))}
    </div>
  );
}
