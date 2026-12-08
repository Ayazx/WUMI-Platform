import { formatTimestamp } from "@/lib/clinic-time";
import Link from "next/link";
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Lock,
  ShieldAlert,
  ShieldCheck,
  Unlock,
} from "lucide-react";
import { WaveTenLinks, type WaveTenDestination } from "@/components/command-palette";
import { readDashboardCapabilities } from "@/lib/dashboard-nav";
import { MotionEnter } from "@/components/motion/motion-enter";
import { selectedFacility } from "@/lib/facility-context";
import { createServerSupabase } from "@/lib/supabase/server";
import { Banner } from "@/components/ui/banner";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { StatGrid, type StatItem } from "@/components/ui/stat-card";
import { SubmitButton } from "@/components/ui/submit-button";
import { refusal } from "@/lib/errors";
import {
  acknowledgeIncident,
  logIncident,
  resolveIncident,
  reviewBreakGlass,
  setFreeze,
} from "./actions";

export const instant = false;

type State = {
  frozen?: boolean;
  reason?: string | null;
  since?: string | null;
  unfrozen_at?: string | null;
};

type Incident = {
  id: string;
  severity: string;
  title: string;
  detected_at: string;
  acknowledged_at: string | null;
  resolved_at: string | null;
  summary: string | null;
};

type BreakGlassReview = {
  outcome: "justified" | "unjustified" | "needs_follow_up" | string;
  reviewer_name: string | null;
  reviewed_at: string;
  note: string | null;
};

type BreakGlassEvent = {
  grant_id: string;
  patient_app_id: string;
  actor_user_id: string;
  actor_name: string | null;
  reason_code: string | null;
  reason: string | null;
  started_at: string;
  expires_at: string;
  is_live: boolean;
  review: BreakGlassReview | null;
};

type BreakGlassQueuePayload = {
  facility_id?: string;
  since?: string;
  total?: number;
  pending_review?: number;
  events?: BreakGlassEvent[];
};

const stamp = (value: string | null | undefined) =>
  formatTimestamp(value);

const humanizeCode = (value: string | null | undefined) => {
  if (!value) return "Emergency access";
  return value.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
};

const SEVERITY_TONES: Record<string, string> = {
  sev1: "border-danger/40 bg-danger-surface text-danger",
  sev2: "border-warn/40 bg-warn-surface text-warn",
  sev3: "border-line-strong bg-sunken text-ink-3",
};

const OUTCOME_TONES: Record<string, { badge: string; label: string }> = {
  justified: {
    badge: "border-success/35 bg-success-surface text-success",
    label: "Justified",
  },
  needs_follow_up: {
    badge: "border-warn/40 bg-warn-surface text-warn",
    label: "Needs follow-up",
  },
  unjustified: {
    badge: "border-danger/40 bg-danger-surface text-danger",
    label: "Unjustified",
  },
};

async function workstationShortcuts(
  supabase: Awaited<ReturnType<typeof createServerSupabase>>,
  facilityId: string,
  palette: boolean,
): Promise<WaveTenDestination[]> {
  async function allowed(permission: string) {
    const { data, error } = await supabase.rpc("api_has_permission", {
      p_permission: permission, p_facility_id: facilityId,
    });
    return !error && data === true;
  }

  const [hospital, configuration, capabilities, communications, pharmacy, lab] = await Promise.all([
    supabase.rpc("api_get_hospital_workstation", { p_facility_id: facilityId }),
    allowed("inpatient.configure"),
    readDashboardCapabilities(supabase, facilityId),
    allowed("comms.handoff.manage"),
    palette && allowed("medication_dispense.write"),
    palette && allowed("lab.specimen.manage"),
  ]);
  const work = hospital.error ? null : hospital.data;
  // The hospital RPC enforces the scoped override and verifies facility type and status.
  // Configuration-only users need the bed board's own authorization check.
  const configure = configuration && work?.operate !== true
    ? await supabase.rpc("api_get_inpatient_board", { p_facility_id: facilityId })
    : null;
  const result: WaveTenDestination[] = [];
  if (work?.operate === true || (!configure?.error && configure?.data?.configure === true)) result.push("beds");
  if (work?.ed === true) result.push("triage");
  if (work?.mar === true || work?.operate === true || work?.transfer === true) result.push("mar");
  if (work?.handover === true) result.push("handover");
  if (capabilities?.operations === true) result.push("quality");
  if (communications) result.push("communications");
  if (pharmacy) result.push("inventory", "reconciliation");
  if (lab) result.push("catalog", "amendments");
  return result;
}

/**
 * The operations desk: stop writes, review emergency break-glass grants, record what happened.
 *
 * Two things this page states rather than hides: a freeze stops writes and NOT reads, and the freeze
 * can be lifted by the same facility's own administrator — so an incident caused by that administrator
 * has to be contained by a super_admin instead. Both sentences are in `docs/operations/RUNBOOK.md`.
 */
export default async function OperationsPage({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string; err?: string; view?: string }>;
}) {
  const sp = await searchParams;
  const supabase = await createServerSupabase();

  const facility = await selectedFacility(supabase);
  const palette = sp.view === "workstation-shortcuts";
  const shortcuts = facility ? workstationShortcuts(supabase, facility.id, palette) : Promise.resolve([]);
  if (palette) return <WaveTenLinks destinations={await shortcuts} manifest />;


  const [
    { data: stateData, error: stateError },
    { data: incidentData, error: incidentError },
    {
      data: { user },
    },
  ] = await Promise.all([
    facility
      ? supabase.rpc("api_get_facility_state", {
          p_organization_id: facility.id,
        })
      : Promise.resolve({ data: null, error: null }),
    facility
      ? supabase.rpc("api_list_incidents", {
          p_organization_id: facility.id,
          p_open_only: true,
        })
      : Promise.resolve({ data: [], error: null }),
    supabase.auth.getUser(),
  ]);

  // The freeze control & break-glass review queue are shown only to callers with staff.manage.
  const { data: permissionData, error: permError } = facility
    ? await supabase.rpc("api_get_user_permissions", {
        p_user_id: user?.id ?? "",
        p_facility_id: facility.id,
      })
    : { data: [] as unknown[], error: null };

  const canManage = ((permissionData ?? []) as { permission: string; granted: boolean }[]).some(
    (p) => p.permission === "staff.manage" && p.granted,
  );

  const { data: bgData, error: bgError } =
    facility && canManage
      ? await supabase.rpc("api_list_break_glass_events", {
          p_facility_id: facility.id,
          p_days: 30,
        })
      : { data: null, error: null };

  const state = (stateData ?? {}) as State;
  const incidents = (incidentData ?? []) as Incident[];
  const frozen = state.frozen === true;
  const unacknowledged = incidents.filter((i) => !i.acknowledged_at).length;

  const bgPayload = (bgData ?? null) as BreakGlassQueuePayload | null;
  const bgEvents = Array.isArray(bgPayload?.events) ? bgPayload.events : [];
  const bgPending =
    typeof bgPayload?.pending_review === "number"
      ? bgPayload.pending_review
      : bgEvents.filter((e) => !e.review).length;

  const stats: StatItem[] = [
    {
      label: "Write status",
      value: stateError ? "Unavailable" : frozen ? "Stopped" : "Open",
      detail: stateError
        ? "Facility status could not be loaded"
        : frozen
          ? `since ${stamp(state.since)}`
          : "all clinical writes allowed",
      tone: stateError ? "warn" : frozen ? "danger" : "accent",
    },
    {
      label: "Open incidents",
      value: incidentError ? "Unavailable" : incidents.length,
      detail: incidentError
        ? "Incident list could not be loaded"
        : unacknowledged > 0
          ? `${unacknowledged} awaiting acknowledgement`
          : "all open incidents acknowledged",
      tone: incidents.length > 0 ? "warn" : "default",
    },
    ...(canManage
      ? [
          {
            label: "Break-glass reviews",
            value: bgError ? "Unavailable" : bgPending,
            detail: bgError
              ? "Reviews could not be loaded"
              : bgEvents.length > 0
                ? `${bgEvents.length} emergency grant${bgEvents.length === 1 ? "" : "s"} in last 30d`
                : "0 emergency grants in last 30d",
            href: bgError ? undefined : "#break-glass-queue",
            tone: bgPending > 0 ? ("warn" as const) : ("default" as const),
          },
        ]
      : [
          {
            label: "Freeze control",
            value: "View only",
            detail: "Facility administrators control updates",
          },
        ]),
    {
      label: "Last state change",
      value: stateError ? "Unavailable" : frozen ? stamp(state.since) : stamp(state.unfrozen_at),
      detail: stateError
        ? "Facility status could not be loaded"
        : (state.reason ?? "No recent pause recorded"),
    },
  ];

  return (
    <div>
      <MotionEnter delayMs={0}>
        <PageHeader
          kicker="Facility Governance"
          title="Operations"
          subtitle={`${facility ? `${facility.name}.` : "No facility is visible to your account."} Review emergency access, incidents and facility-wide controls.`}
        />
        <div className="flex flex-wrap gap-3 text-sm font-medium text-accent-ink">
          <Link href="/operations/branding" className="underline">Facility branding</Link>
          <Link href="/operations/security-report" className="underline">Facility security report</Link>
          <Link href="/operations/automations" className="underline">Automation workers</Link>
        </div>
        <WaveTenLinks destinations={await shortcuts} />
      </MotionEnter>

      {sp.err && <Banner tone="warn">{refusal(sp.err)}</Banner>}
      {sp.ok === "frozen" && (
        <Banner tone="warn">
          Writes are now refused at this facility. The reason is recorded. Charts can still be
          opened.
        </Banner>
      )}
      {sp.ok === "unfrozen" && <Banner>Writes are allowed again. The reason is recorded.</Banner>}
      {sp.ok === "logged" && (
        <Banner>Incident recorded. Someone should acknowledge it next.</Banner>
      )}
      {sp.ok === "acknowledged" && <Banner>Incident acknowledged.</Banner>}
      {sp.ok === "resolved" && <Banner>Incident resolved, with the summary you wrote.</Banner>}
      {sp.ok === "bg_reviewed" && (
        <Banner tone="success">
          Emergency break-glass review recorded. The clinician has been notified and the audit trail
          is sealed.
        </Banner>
      )}

      {stateError && <Banner tone="warn">{refusal(stateError.message)}</Banner>}
      {incidentError && <Banner tone="warn">{refusal(incidentError.message)}</Banner>}
      {permError && <Banner tone="warn">{refusal(permError.message)}</Banner>}
      {bgError && <Banner tone="warn">{refusal(bgError.message)}</Banner>}

      {!facility ? null : (
        <div className="space-y-8">
          {canManage && !bgError && (
            <MotionEnter delayMs={0}>
              <div id="break-glass-queue" className="scroll-mt-20">
                <SectionCard
                  title="Review emergency access"
                  titleId="break-glass-heading"
                  description="Emergency chart access in the last 30 days. Another administrator must review each grant."
                  action={
                    bgPending > 0 ? (
                      <span className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-warn/40 bg-warn-surface px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-[0.06em] text-warn">
                        <ShieldAlert className="h-3 w-3" aria-hidden="true" />
                        <span>{bgPending} pending review</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-success/35 bg-success-surface px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-[0.06em] text-success">
                        <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                        <span>All reviewed</span>
                      </span>
                    )
                  }
                  noPadding={bgEvents.length === 0}
                >
                  {bgEvents.length === 0 ? (
                    <EmptyState
                      icon={<ShieldCheck className="h-5 w-5" aria-hidden="true" />}
                      title="No emergency break-glass grants in the last 30 days"
                      description="When a clinician invokes emergency break-glass access on a chart without active consent, the grant appears here for independent administrative review."
                    />
                  ) : (
                    <ul className="space-y-4">
                      {[...bgEvents]
                        .sort((a, b) => Number(Boolean(a.review)) - Number(Boolean(b.review)))
                        .map((ev) => {
                          const isSelf = Boolean(user?.id && ev.actor_user_id === user.id);
                          const outcomeMeta = ev.review
                            ? (OUTCOME_TONES[ev.review.outcome] ?? {
                                badge: "border-line-strong bg-sunken text-ink-2",
                                label: humanizeCode(ev.review.outcome),
                              })
                            : null;

                          return (
                            <li
                              key={ev.grant_id}
                              className="rounded-[var(--radius-md)] border border-line bg-sunken/50 p-4"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] border border-warn/40 bg-warn-surface px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.06em] text-warn">
                                    <ShieldAlert className="h-3 w-3" aria-hidden="true" />
                                    <span>{humanizeCode(ev.reason_code)}</span>
                                  </span>
                                  <span className="rounded-[var(--radius-sm)] border border-line-strong bg-surface px-2 py-0.5 font-mono text-xs font-medium text-ink">
                                    {ev.patient_app_id}
                                  </span>
                                  {ev.is_live ? (
                                    <span className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] border border-danger/40 bg-danger-surface px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.06em] text-danger">
                                      <Clock className="h-3 w-3" aria-hidden="true" />
                                      <span>Active grant</span>
                                    </span>
                                  ) : (
                                    <span className="font-mono text-[11px] text-ink-3">
                                      Expired
                                    </span>
                                  )}
                                </div>

                                {outcomeMeta ? (
                                  <span
                                    className={`inline-flex items-center gap-1 rounded-[var(--radius-sm)] border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.06em] ${outcomeMeta.badge}`}
                                  >
                                    <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                                    <span>{outcomeMeta.label}</span>
                                  </span>
                                ) : (
                                  <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.06em] text-warn">
                                    Awaiting review
                                  </span>
                                )}
                              </div>

                              <p className="mt-2 text-sm text-ink">
                                <span className="font-semibold">
                                  {ev.actor_name ?? "Clinician"}
                                </span>
                                <span className="text-ink-3">
                                  {" "}
                                  · Granted {stamp(ev.started_at)} · Expires {stamp(ev.expires_at)}
                                </span>
                              </p>

                              {ev.reason && (
                                <p className="mt-1.5 rounded-[var(--radius-sm)] border border-line bg-surface/70 px-3 py-2 text-xs leading-relaxed text-ink-2">
                                  <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-ink-3">
                                    Justification:{" "}
                                  </span>
                                  {ev.reason}
                                </p>
                              )}

                              {ev.review ? (
                                <div className="mt-3 border-t border-line pt-3 text-xs text-ink-2">
                                  <p className="font-mono text-[11px] text-ink-3">
                                    Reviewed by{" "}
                                    <span className="font-medium text-ink">
                                      {ev.review.reviewer_name ?? "Administrator"}
                                    </span>{" "}
                                    on {stamp(ev.review.reviewed_at)}
                                  </p>
                                  {ev.review.note && (
                                    <p className="mt-1 text-ink-2">{ev.review.note}</p>
                                  )}
                                </div>
                              ) : isSelf ? (
                                <p className="mt-3 border-t border-line pt-3 text-xs text-ink-3">
                                  Another facility administrator must review your emergency access.
                                </p>
                              ) : (
                                <details className="mt-3 border-t border-line pt-3">
                                  <summary className="cursor-pointer text-sm font-semibold text-accent-ink">
                                    Review this event
                                  </summary>
                                  <form
                                    action={reviewBreakGlass}
                                    className="mt-3 grid gap-3 pt-3 sm:grid-cols-[180px_1fr_auto] sm:items-end"
                                  >
                                    <input type="hidden" name="grantId" value={ev.grant_id} />
                                    <label className="grid gap-1 text-xs font-medium uppercase tracking-wide text-ink-3">
                                      Outcome
                                      <select
                                        name="outcome"
                                        required
                                        defaultValue=""
                                        className="w-full rounded-[var(--radius-sm)] border border-line-strong bg-surface px-3 py-2 text-sm font-normal normal-case tracking-normal text-ink"
                                      >
                                        <option value="" disabled>
                                          Choose an outcome
                                        </option>
                                        <option value="justified">Justified</option>
                                        <option value="needs_follow_up">Needs follow-up</option>
                                        <option value="unjustified">Unjustified</option>
                                      </select>
                                    </label>
                                    <label className="grid gap-1 text-xs font-medium uppercase tracking-wide text-ink-3">
                                      Why you chose this outcome (at least 10 characters)
                                      <input
                                        name="note"
                                        required
                                        minLength={10}
                                        placeholder="Leave out patient names and identifiers"
                                        className="w-full rounded-[var(--radius-sm)] border border-line-strong bg-surface px-3 py-2 text-sm font-normal normal-case tracking-normal text-ink"
                                      />
                                    </label>
                                    <SubmitButton className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] bg-accent px-4 py-2 text-sm font-semibold hover:bg-accent-hover">
                                      <ClipboardCheck className="h-4 w-4" aria-hidden="true" />
                                      <span>Record review</span>
                                    </SubmitButton>
                                  </form>
                                </details>
                              )}
                            </li>
                          );
                        })}
                    </ul>
                  )}
                </SectionCard>
              </div>
            </MotionEnter>
          )}

          <MotionEnter delayMs={40}>
            <StatGrid items={stats} />
          </MotionEnter>

          <MotionEnter delayMs={80}>
            <div className="grid gap-6 lg:grid-cols-2">
              <SectionCard
                title={
                  stateError
                    ? "Facility update status unavailable"
                    : frozen
                      ? "Writes are stopped"
                      : "Writes are open"
                }
                titleId="freeze-heading"
                description="Pausing updates affects every staff member at this facility. Existing records stay available to read."
                action={
                  stateError ? undefined : frozen ? (
                    <span className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-danger/40 bg-danger-surface px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-[0.06em] text-danger">
                      <Lock className="h-3 w-3" aria-hidden="true" />
                      <span>Frozen</span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-success/35 bg-success-surface px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-[0.06em] text-success">
                      <Unlock className="h-3 w-3" aria-hidden="true" />
                      <span>Active</span>
                    </span>
                  )
                }
              >
                {stateError ? (
                  <p className="text-sm text-ink-2">
                    Reload the page to check whether updates are paused.
                  </p>
                ) : frozen ? (
                  <div className="space-y-4">
                    <div className="rounded-[var(--radius-sm)] border border-danger/35 bg-danger-surface px-3.5 py-3 text-sm text-danger">
                      <p className="font-medium">
                        Frozen since {stamp(state.since)}. Reason: {state.reason ?? "—"}
                      </p>
                    </div>
                    <p className="text-xs leading-relaxed text-ink-3">
                      Staff can still read records. Contact a platform administrator if the incident
                      involves a facility administrator.
                    </p>
                    {canManage ? (
                      <form action={setFreeze} className="grid gap-3 pt-1">
                        <input type="hidden" name="organizationId" value={facility.id} />
                        <input type="hidden" name="frozen" value="false" />
                        <label className="grid gap-1.5 text-xs font-medium uppercase tracking-wide text-ink-3">
                          What was found and resolved
                          <input
                            name="reason"
                            required
                            className="w-full rounded-[var(--radius-sm)] border border-line-strong bg-surface px-3 py-2 text-sm font-normal normal-case tracking-normal text-ink"
                          />
                        </label>
                        <SubmitButton className="inline-flex w-fit items-center gap-1.5 rounded-[var(--radius-sm)] bg-accent px-4 py-2 text-sm font-semibold hover:bg-accent-hover">
                          <Unlock className="h-4 w-4" aria-hidden="true" />
                          <span>Allow writes again</span>
                        </SubmitButton>
                      </form>
                    ) : (
                      <p className="text-sm text-ink-3">
                        Only an administrator at this facility can allow writes again.
                      </p>
                    )}
                  </div>
                ) : (
                  <div className="space-y-4">
                    {state.unfrozen_at && (
                      <p className="rounded-[var(--radius-sm)] border border-line bg-sunken px-3.5 py-2.5 text-xs text-ink-3">
                        Last lifted {stamp(state.unfrozen_at)}. Reason then: {state.reason ?? "—"}
                      </p>
                    )}
                    {canManage ? (
                      <form action={setFreeze} className="grid gap-3">
                        <input type="hidden" name="organizationId" value={facility.id} />
                        <input type="hidden" name="frozen" value="true" />
                        <label className="grid gap-1.5 text-xs font-medium uppercase tracking-wide text-ink-3">
                          What you observed and why writes must stop
                          <input
                            name="reason"
                            required
                            className="w-full rounded-[var(--radius-sm)] border border-line-strong bg-surface px-3 py-2 text-sm font-normal normal-case tracking-normal text-ink"
                          />
                        </label>
                        <SubmitButton className="inline-flex w-fit items-center gap-1.5 rounded-[var(--radius-sm)] border border-danger/40 bg-danger-surface px-4 py-2 text-sm font-semibold text-danger hover:bg-danger/20">
                          <Lock className="h-4 w-4" aria-hidden="true" />
                          <span>Stop all writes</span>
                        </SubmitButton>
                      </form>
                    ) : (
                      <p className="text-sm text-ink-3">
                        Your role cannot stop writes. Ask an administrator at this facility.
                      </p>
                    )}
                  </div>
                )}
              </SectionCard>

              <SectionCard
                title="Record an incident"
                titleId="log-heading"
                description="Describe what happened. Keep patient names and identifiers in the clinical record."
              >
                <form action={logIncident} className="grid gap-4">
                  <input type="hidden" name="organizationId" value={facility.id} />
                  <label className="grid gap-1.5 text-xs font-medium uppercase tracking-wide text-ink-3">
                    Severity
                    <select
                      name="severity"
                      defaultValue="sev2"
                      className="w-full rounded-[var(--radius-sm)] border border-line-strong bg-surface px-3 py-2 text-sm font-normal normal-case tracking-normal text-ink"
                    >
                      <option value="sev1">sev1 · data at risk</option>
                      <option value="sev2">sev2 · capability wrong</option>
                      <option value="sev3">sev3 · cosmetic</option>
                    </select>
                    <span className="text-xs font-normal normal-case tracking-normal text-ink-3">
                      sev1: data at risk or crossed between patients. sev2: a capability is wrong for real work. sev3: cosmetic or a single user.
                    </span>
                  </label>
                  <label className="grid gap-1.5 text-xs font-medium uppercase tracking-wide text-ink-3">
                    Describe the issue in one line
                    <input
                      name="title"
                      required
                      className="w-full rounded-[var(--radius-sm)] border border-line-strong bg-surface px-3 py-2 text-sm font-normal normal-case tracking-normal text-ink"
                    />
                  </label>
                  <SubmitButton className="inline-flex w-fit items-center gap-1.5 rounded-[var(--radius-sm)] bg-accent px-4 py-2 text-sm font-semibold hover:bg-accent-hover">
                    <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                    <span>Record incident</span>
                  </SubmitButton>
                </form>
              </SectionCard>
            </div>
          </MotionEnter>

          <MotionEnter delayMs={160}>
            <SectionCard
              title="Open incidents"
              titleId="incidents-heading"
              description="Acknowledge active incidents as you pick them up, and record a summary without patient details when resolving."
              noPadding={incidents.length === 0}
            >
              {incidentError ? (
                <p className="p-4 text-sm text-ink-2">The incident list could not be loaded.</p>
              ) : incidents.length === 0 ? (
                <EmptyState
                  icon={<ShieldCheck className="h-5 w-5" aria-hidden="true" />}
                  title="Nothing open at this facility."
                  description="All operational incidents are resolved. Record a new incident above if an issue arises."
                />
              ) : (
                <ul className="space-y-4">
                  {incidents.map((i) => {
                    const sevClass =
                      SEVERITY_TONES[i.severity.toLowerCase()] ?? SEVERITY_TONES.sev3;
                    return (
                      <li
                        key={i.id}
                        className="rounded-[var(--radius-md)] border border-line bg-sunken/50 p-4"
                      >
                        <div className="flex flex-wrap items-center gap-2.5">
                          <span
                            className={`inline-flex items-center gap-1 rounded-[var(--radius-sm)] border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.06em] ${sevClass}`}
                          >
                            <ShieldAlert className="h-3 w-3" aria-hidden="true" />
                            <span>{i.severity}</span>
                          </span>
                          <p className="text-sm font-semibold text-ink">{i.title}</p>
                        </div>
                        <p className="mt-1.5 font-mono text-xs text-ink-3">
                          Detected {stamp(i.detected_at)} · acknowledged{" "}
                          {i.acknowledged_at ? stamp(i.acknowledged_at) : "not yet"}
                        </p>

                        {!i.acknowledged_at && (
                          <form action={acknowledgeIncident} className="mt-3">
                            <input type="hidden" name="incidentId" value={i.id} />
                            <SubmitButton className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-line-strong bg-raised px-3 py-1.5 text-xs font-semibold text-ink-2 hover:bg-hover hover:text-ink">
                              <ClipboardCheck className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Acknowledge — I am picking this up</span>
                            </SubmitButton>
                          </form>
                        )}

                        <form
                          action={resolveIncident}
                          className="mt-3 flex flex-wrap items-end gap-3 border-t border-line pt-3"
                        >
                          <input type="hidden" name="incidentId" value={i.id} />
                          <label className="min-w-60 flex-1 grid gap-1.5 text-xs font-medium uppercase tracking-wide text-ink-3">
                            What actually happened (no patient identifiers)
                            <input
                              name="summary"
                              className="w-full rounded-[var(--radius-sm)] border border-line-strong bg-surface px-3 py-2 text-sm font-normal normal-case tracking-normal text-ink"
                            />
                          </label>
                          <SubmitButton className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] bg-accent px-4 py-2 text-sm font-semibold hover:bg-accent-hover">
                            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                            <span>Resolve</span>
                          </SubmitButton>
                        </form>
                      </li>
                    );
                  })}
                </ul>
              )}
            </SectionCard>
          </MotionEnter>
        </div>
      )}
    </div>
  );
}
