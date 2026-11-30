import { selectedFacility } from "@/lib/facility-context";
import { createServerSupabase } from "@/lib/supabase/server";
import { Banner } from "@/components/ui/banner";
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

  return (
    <div>

      <header className="mb-6">
        <h1 className="text-2xl font-semibold">Operations</h1>
        <p className="mt-1 max-w-prose text-sm text-ink-3">
          {facility ? `${facility.name}.` : "No facility is visible to your account."} Freezing stops
          every write at this facility — whichever screen makes it. Reads keep working, and nobody
          loses a role.
        </p>
      </header>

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
          <section
            aria-labelledby="freeze-heading"
            className="mb-8 rounded-[var(--radius-md)] border border-line bg-raised p-5"
          >
            <h2 id="freeze-heading" className="text-lg font-semibold">
              {frozen ? "Writes are stopped" : "Writes are open"}
            </h2>

            {frozen ? (
              <>
                <p className="mt-1 max-w-prose text-sm text-ink-2">
                  Frozen since {stamp(state.since)}. Reason: {state.reason ?? "—"}
                </p>
                <p className="mt-2 max-w-prose text-xs text-ink-3">
                  Reads are unaffected. A super_admin can also lift this; a freeze applied by a
                  super_admin is still liftable here, which is why an incident caused by this
                  facility&apos;s own administrator needs a super_admin to hold it.
                </p>
                {canManage ? (
                  <form action={setFreeze} className="mt-4 flex flex-wrap items-end gap-3">
                    <input type="hidden" name="organizationId" value={facility.id} />
                    <input type="hidden" name="frozen" value="false" />
                    <label className="flex-1 text-sm">
                      <span className="mb-1 block text-ink-3">What was found and resolved</span>
                      <input
                        name="reason"
                        required
                        className="w-full rounded-[var(--radius-sm)] border border-line-strong bg-surface px-3 py-1.5 text-sm"
                      />
                    </label>
                    <SubmitButton className="rounded-[var(--radius-sm)] bg-accent px-3 py-1.5 text-sm font-medium text-ink hover:bg-accent-hover">
                      Allow writes again
                    </SubmitButton>
                  </form>
                ) : (
                  <p className="mt-3 text-sm text-ink-3">
                    Only an administrator at this facility can allow writes again.
                  </p>
                )}
              </>
            ) : (
              <>
                {state.unfrozen_at && (
                  <p className="mt-1 text-sm text-ink-3">
                    Last lifted {stamp(state.unfrozen_at)}. Reason then: {state.reason ?? "—"}
                  </p>
                )}
                {canManage ? (
                  <form action={setFreeze} className="mt-4 flex flex-wrap items-end gap-3">
                    <input type="hidden" name="organizationId" value={facility.id} />
                    <input type="hidden" name="frozen" value="true" />
                    <label className="flex-1 text-sm">
                      <span className="mb-1 block text-ink-3">
                        What you observed and why writes must stop
                      </span>
                      <input
                        name="reason"
                        required
                        className="w-full rounded-[var(--radius-sm)] border border-line-strong bg-surface px-3 py-1.5 text-sm"
                      />
                    </label>
                    <SubmitButton className="rounded-[var(--radius-sm)] bg-danger-surface border border-danger/40 px-3 py-1.5 text-sm font-medium text-danger hover:bg-danger/20">
                      Stop all writes
                    </SubmitButton>
                  </form>
                ) : (
                  <p className="mt-3 text-sm text-ink-3">
                    Your role cannot stop writes. Ask an administrator at this facility.
                  </p>
                )}
              </>
            )}
          </section>

          <section aria-labelledby="incidents-heading" className="mb-8">
            <h2 id="incidents-heading" className="mb-3 text-lg font-semibold">
              Open incidents
            </h2>

            {incidents.length === 0 ? (
              <p className="text-sm text-ink-3">Nothing open at this facility.</p>
            ) : (
              <ul className="space-y-3">
                {incidents.map((i) => (
                  <li
                    key={i.id}
                    className="rounded-[var(--radius-md)] border border-line bg-raised p-4"
                  >
                    <p className="text-sm font-medium">
                      <span className="me-2 rounded-[var(--radius-sm)] border border-line-strong px-1.5 py-0.5 text-xs uppercase text-ink-3">
                        {i.severity}
                      </span>
                      {i.title}
                    </p>
                    <p className="mt-1 text-xs text-ink-3">
                      Detected {stamp(i.detected_at)} · acknowledged{" "}
                      {i.acknowledged_at ? stamp(i.acknowledged_at) : "not yet"}
                    </p>

                    {!i.acknowledged_at && (
                      <form action={acknowledgeIncident} className="mt-3">
                        <input type="hidden" name="incidentId" value={i.id} />
                        <SubmitButton className="rounded-[var(--radius-sm)] border border-line-strong px-3 py-1.5 text-sm text-ink-2 hover:bg-surface">
                          Acknowledge — I am picking this up
                        </SubmitButton>
                      </form>
                    )}

                    <form action={resolveIncident} className="mt-3 flex flex-wrap items-end gap-3">
                      <input type="hidden" name="incidentId" value={i.id} />
                      <label className="flex-1 text-sm">
                        <span className="mb-1 block text-ink-3">
                          What actually happened (no patient identifiers)
                        </span>
                        <input
                          name="summary"
                          className="w-full rounded-[var(--radius-sm)] border border-line-strong bg-surface px-3 py-1.5 text-sm"
                        />
                      </label>
                      <SubmitButton className="rounded-[var(--radius-sm)] bg-accent px-3 py-1.5 text-sm font-medium text-ink hover:bg-accent-hover">
                        Resolve
                      </SubmitButton>
                    </form>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section
            aria-labelledby="log-heading"
            className="rounded-[var(--radius-md)] border border-line bg-raised p-5"
          >
            <h2 id="log-heading" className="text-lg font-semibold">
              Record an incident
            </h2>
            <p className="mt-1 max-w-prose text-xs text-ink-3">
              The row is the memory; a chat message is not. No patient identifiers here — reference the
              chart in the ticket system instead.
            </p>
            <form action={logIncident} className="mt-4 flex flex-wrap items-end gap-3">
              <input type="hidden" name="organizationId" value={facility.id} />
              <label className="text-sm">
                <span className="mb-1 block text-ink-3">Severity</span>
                <select
                  name="severity"
                  defaultValue="sev2"
                  className="rounded-[var(--radius-sm)] border border-line-strong bg-surface px-3 py-1.5 text-sm"
                >
                  <option value="sev1">sev1 — data at risk or crossed between patients</option>
                  <option value="sev2">sev2 — a capability is wrong for real work</option>
                  <option value="sev3">sev3 — cosmetic or a single user</option>
                </select>
              </label>
              <label className="flex-1 text-sm">
                <span className="mb-1 block text-ink-3">One line: what is wrong</span>
                <input
                  name="title"
                  required
                  className="w-full rounded-[var(--radius-sm)] border border-line-strong bg-surface px-3 py-1.5 text-sm"
                />
              </label>
              <SubmitButton className="rounded-[var(--radius-sm)] bg-accent px-3 py-1.5 text-sm font-medium text-ink hover:bg-accent-hover">
                Record incident
              </SubmitButton>
            </form>
          </section>
        </>
      )}
    </div>
  );
}
