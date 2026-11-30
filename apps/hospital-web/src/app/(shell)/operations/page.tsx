import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Lock,
  ShieldAlert,
  ShieldCheck,
  Unlock,
} from "lucide-react";
import { selectedFacility } from "@/lib/facility-context";
import { createServerSupabase } from "@/lib/supabase/server";
import { Banner } from "@/components/ui/banner";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { StatGrid, type StatItem } from "@/components/ui/stat-card";
import { SubmitButton } from "@/components/ui/submit-button";
import { refusal } from "@/lib/errors";
import { acknowledgeIncident, logIncident, resolveIncident, setFreeze } from "./actions";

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

const stamp = (value: string | null | undefined) =>
  value ? value.slice(0, 16).replace("T", " ") : "—";

const SEVERITY_TONES: Record<string, string> = {
  sev1: "border-danger/40 bg-danger-surface text-danger",
  sev2: "border-warn/40 bg-warn-surface text-warn",
  sev3: "border-line-strong bg-sunken text-ink-3",
};

/**
 * The operations desk: stop writes, record what happened.
 *
 * Two things this page states rather than hides: a freeze stops writes and NOT reads, and the freeze
 * can be lifted by the same facility's own administrator — so an incident caused by that administrator
 * has to be contained by a super_admin instead. Both sentences are in `docs/operations/RUNBOOK.md`.
 */
export default async function OperationsPage({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string; err?: string }>;
}) {
  const sp = await searchParams;
  const supabase = await createServerSupabase();

  const facility = await selectedFacility(supabase);

  const [{ data: stateData, error: stateError }, { data: incidentData, error: incidentError }] =
    await Promise.all([
      facility
        ? supabase.rpc("api_get_facility_state", { p_organization_id: facility.id })
        : Promise.resolve({ data: null, error: null }),
      facility
        ? supabase.rpc("api_list_incidents", {
            p_organization_id: facility.id,
            p_open_only: true,
          })
        : Promise.resolve({ data: [], error: null }),
    ]);

  // The freeze control is shown only to a caller the RPC would actually accept. A button that always
  // answers not_authorized teaches people to ignore refusals.
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const { data: permissionData, error: permError } = facility
    ? await supabase.rpc("api_get_user_permissions", {
        p_user_id: user?.id ?? "",
        p_facility_id: facility.id,
      })
    : { data: [] as unknown[], error: null };
  const canManage = ((permissionData ?? []) as { permission: string; granted: boolean }[]).some(
    (p) => p.permission === "staff.manage" && p.granted,
  );

  const state = (stateData ?? {}) as State;
  const incidents = (incidentData ?? []) as Incident[];
  const frozen = state.frozen === true;
  const unacknowledged = incidents.filter((i) => !i.acknowledged_at).length;

  const stats: StatItem[] = [
    {
      label: "Write status",
      value: frozen ? "Stopped" : "Open",
      detail: frozen ? `since ${stamp(state.since)}` : "all clinical writes allowed",
      tone: frozen ? "danger" : "accent",
    },
    {
      label: "Open incidents",
      value: incidents.length,
      detail:
        unacknowledged > 0
          ? `${unacknowledged} awaiting acknowledgement`
          : "all open incidents acknowledged",
      tone: incidents.length > 0 ? "warn" : "default",
    },
    {
      label: "Freeze control",
      value: canManage ? "Authorized" : "View only",
      detail: canManage ? "facility admin scope" : "requires staff.manage",
    },
    {
      label: "Last state change",
      value: frozen ? stamp(state.since) : stamp(state.unfrozen_at),
      detail: state.reason ?? "no recent freeze recorded",
    },
  ];

  return (
    <div>
      <PageHeader
        kicker="Facility Governance"
        title="Operations"
        subtitle={`${facility ? `${facility.name}.` : "No facility is visible to your account."} Freezing stops every write at this facility — whichever screen makes it. Reads keep working, and nobody loses a role.`}
      />

      {sp.err && <Banner tone="warn">{refusal(sp.err)}</Banner>}
      {sp.ok === "frozen" && (
        <Banner tone="warn">
          Writes are now refused at this facility. The reason is recorded. Charts can still be opened.
        </Banner>
      )}
      {sp.ok === "unfrozen" && <Banner>Writes are allowed again. The reason is recorded.</Banner>}
      {sp.ok === "logged" && <Banner>Incident recorded. Someone should acknowledge it next.</Banner>}
      {sp.ok === "acknowledged" && <Banner>Incident acknowledged.</Banner>}
      {sp.ok === "resolved" && <Banner>Incident resolved, with the summary you wrote.</Banner>}

      {stateError && <Banner tone="warn">{refusal(stateError.message)}</Banner>}
      {incidentError && <Banner tone="warn">{refusal(incidentError.message)}</Banner>}
      {permError && <Banner tone="warn">{refusal(permError.message)}</Banner>}

      {!facility ? null : (
        <>
          <StatGrid items={stats} />

          <div className="mb-8 grid gap-6 lg:grid-cols-2">
            <SectionCard
              title={frozen ? "Writes are stopped" : "Writes are open"}
              titleId="freeze-heading"
              description="Facility-wide write circuit breaker. Reads remain available at all times."
              action={
                frozen ? (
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
              {frozen ? (
                <div className="space-y-4">
                  <div className="rounded-[var(--radius-sm)] border border-danger/35 bg-danger-surface px-3.5 py-3 text-sm text-danger">
                    <p className="font-medium">
                      Frozen since {stamp(state.since)}. Reason: {state.reason ?? "—"}
                    </p>
                  </div>
                  <p className="text-xs leading-relaxed text-ink-3">
                    Reads are unaffected. A super_admin can also lift this; a freeze applied by a
                    super_admin is still liftable here, which is why an incident caused by this
                    facility&apos;s own administrator needs a super_admin to hold it.
                  </p>
                  {canManage ? (
                    <form action={setFreeze} className="grid gap-3 pt-1">
                      <input type="hidden" name="organizationId" value={facility.id} />
                      <input type="hidden" name="frozen" value="false" />
                      <label className="grid gap-1.5 text-xs font-medium uppercase tracking-wide text-ink-4">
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
                      <label className="grid gap-1.5 text-xs font-medium uppercase tracking-wide text-ink-4">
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
              description="The row is the memory; a chat message is not. No patient identifiers here — reference the chart in the ticket system instead."
            >
              <form action={logIncident} className="grid gap-4">
                <input type="hidden" name="organizationId" value={facility.id} />
                <label className="grid gap-1.5 text-xs font-medium uppercase tracking-wide text-ink-4">
                  Severity
                  <select
                    name="severity"
                    defaultValue="sev2"
                    className="w-full rounded-[var(--radius-sm)] border border-line-strong bg-surface px-3 py-2 text-sm font-normal normal-case tracking-normal text-ink"
                  >
                    <option value="sev1">sev1 — data at risk or crossed between patients</option>
                    <option value="sev2">sev2 — a capability is wrong for real work</option>
                    <option value="sev3">sev3 — cosmetic or a single user</option>
                  </select>
                </label>
                <label className="grid gap-1.5 text-xs font-medium uppercase tracking-wide text-ink-4">
                  One line: what is wrong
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

          <SectionCard
            title="Open incidents"
            titleId="incidents-heading"
            description="Acknowledge active incidents as you pick them up, and record a non-PHI summary when resolving."
            noPadding={incidents.length === 0}
          >
            {incidents.length === 0 ? (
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
                        <label className="min-w-60 flex-1 grid gap-1.5 text-xs font-medium uppercase tracking-wide text-ink-4">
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
        </>
      )}
    </div>
  );
}
