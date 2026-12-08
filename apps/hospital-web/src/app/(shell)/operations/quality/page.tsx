import { formatDay } from "@/lib/clinic-time";
import { randomUUID } from "node:crypto";
import { ShieldCheck } from "lucide-react";
import { Banner } from "@/components/ui/banner";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { StatusBadge } from "@/components/ui/status-badge";
import { SubmitButton } from "@/components/ui/submit-button";
import { selectedFacility } from "@/lib/facility-context";
import { createServerSupabase } from "@/lib/supabase/server";
import { upsertQualityIncident } from "./actions";

export const instant = false;

type QualityMeasure = {
  id: string;
  measure_code: string;
  title: string;
  numerator_definition: string;
  denominator_definition: string;
  denominator_count: number;
  cohort_suppressed: boolean;
  numerator_count: number | null;
  rate_percent: number | null;
  period_end: string | null;
};

type QualityIncident = {
  id: string;
  title: string;
  severity: string;
  status: string;
  occurred_at: string;
  closed_at: string | null;
  request_id?: string;
};

type ExperienceSummary = {
  ok: boolean;
  cohort_suppressed: boolean;
  total_responses: number | null;
  average_rating: number | null;
  assisted_support_count: number | null;
};

const CONTROL =
  "w-full rounded-[var(--radius-sm)] border border-line-strong bg-sunken px-3 py-2 text-sm text-ink";

export default async function OperationsQualityPage({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string; err?: string }>;
}) {
  const supabase = await createServerSupabase();
  const [facility, sp] = await Promise.all([selectedFacility(supabase), searchParams]);

  const [qualityRes, expRes] = facility
    ? await Promise.all([
        supabase.rpc("api_get_facility_quality_dashboard", { p_facility_id: facility.id }),
        supabase.rpc("api_get_facility_experience_summary", { p_facility_id: facility.id }),
      ])
    : [null, null];

  const measures: QualityMeasure[] = Array.isArray(qualityRes?.data?.measures)
    ? qualityRes.data.measures
    : [];
  const incidents: QualityIncident[] = Array.isArray(qualityRes?.data?.incidents)
    ? qualityRes.data.incidents
    : [];
  const exp = expRes && !expRes.error ? (expRes.data as ExperienceSummary) : null;

  return (
    <div className="space-y-6">
      <PageHeader
        backHref="/operations"
        backLabel="Back to operations"
        title="Private quality measures & incident follow-through"
        subtitle={facility?.name}
      />

      {sp.err && (
        <Banner tone="warn">
          Could not save quality incident ({sp.err}). Check fields and facility access.
        </Banner>
      )}
      {sp.ok === "incident_saved" && (
        <Banner tone="success">Quality incident updated.</Banner>
      )}

      {!facility ? (
        <Banner tone="warn">
          Select an active facility to view private quality measures and incident follow-through.
        </Banner>
      ) : (
        <>
          <SectionCard
            title="Patient experience summary"
            description="Small-cohort rule: ratings stay hidden until at least 5 different patients have responded."
          >
            {!exp ? (
              <p className="text-sm text-ink-3">Experience summary unavailable.</p>
            ) : exp.cohort_suppressed ? (
              <div className="flex flex-wrap items-center gap-2 rounded-[var(--radius-sm)] border border-line bg-sunken p-3 text-sm">
                <StatusBadge status="Cohort < 5 suppressed" />
                <span className="text-ink-2">
                  Fewer than 5 different patients have responded; ratings are hidden to protect their privacy.
                </span>
              </div>
            ) : (
              <dl className="grid gap-3 text-sm sm:grid-cols-3">
                <div className="rounded-[var(--radius-sm)] border border-line bg-sunken p-3">
                  <dt className="text-xs text-ink-3">Total responses</dt>
                  <dd className="mt-1 font-mono text-lg font-semibold tabular-nums text-ink">
                    {exp.total_responses}
                  </dd>
                </div>
                <div className="rounded-[var(--radius-sm)] border border-line bg-sunken p-3">
                  <dt className="text-xs text-ink-3">Average rating</dt>
                  <dd className="mt-1 font-mono text-lg font-semibold tabular-nums text-ink">
                    {exp.average_rating} / 5
                  </dd>
                </div>
                <div className="rounded-[var(--radius-sm)] border border-line bg-sunken p-3">
                  <dt className="text-xs text-ink-3">Assisted support requests</dt>
                  <dd className="mt-1 font-mono text-lg font-semibold tabular-nums text-ink">
                    {exp.assisted_support_count ?? 0}
                  </dd>
                </div>
              </dl>
            )}
          </SectionCard>

          <SectionCard
            title="Facility clinical quality measures"
            description="Explicit numerator/denominator definitions with small-cohort suppression (< 5)."
          >
            {measures.length === 0 ? (
              <p className="text-sm text-ink-3">No approved active quality measures configured for this facility yet.</p>
            ) : (
              <div className="space-y-3">
                {measures.map((m) => (
                  <div key={m.id} className="rounded-[var(--radius-md)] border border-line bg-sunken p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="font-mono text-xs text-ink-3">{m.measure_code}</p>
                        <h3 className="text-sm font-semibold text-ink">{m.title}</h3>
                      </div>
                      {m.cohort_suppressed ? (
                        <StatusBadge status="Cohort < 5 suppressed" />
                      ) : (
                        <span className="font-mono text-base font-semibold tabular-nums text-accent-ink">
                          {m.rate_percent}%
                        </span>
                      )}
                    </div>
                    <dl className="mt-3 grid gap-2 text-xs sm:grid-cols-3">
                      <div>
                        <dt className="text-ink-3">Numerator</dt>
                        <dd className="text-ink-2">{m.numerator_definition}</dd>
                      </div>
                      <div>
                        <dt className="text-ink-3">Denominator</dt>
                        <dd className="text-ink-2">{m.denominator_definition}</dd>
                      </div>
                      <div>
                        <dt className="text-ink-3">Eligible denominator count</dt>
                        <dd className="font-mono tabular-nums text-ink">{m.denominator_count}</dd>
                      </div>
                    </dl>
                  </div>
                ))}
              </div>
            )}
          </SectionCard>

          <SectionCard
            title="Incident follow-through board"
            description="Log quality or safety incidents with root-cause tracking and closure ownership."
          >
            <form action={upsertQualityIncident} className="mb-5 grid gap-3 rounded-[var(--radius-md)] border border-line bg-sunken p-4 sm:grid-cols-2">
              <input type="hidden" name="requestId" value={randomUUID()} />
              <label className="grid gap-1 text-xs font-medium text-ink-2">
                Incident title
                <input name="title" minLength={3} maxLength={160} required className={CONTROL} />
              </label>
              <label className="grid gap-1 text-xs font-medium text-ink-2">
                Severity
                <select name="severity" defaultValue="moderate" className={CONTROL}>
                  <option value="low">Low</option>
                  <option value="moderate">Moderate</option>
                  <option value="high">High</option>
                  <option value="critical">Critical</option>
                </select>
              </label>
              <label className="grid gap-1 text-xs font-medium text-ink-2 sm:col-span-2">
                Root-cause summary (encrypted at rest)
                <textarea name="rootCause" rows={2} className={CONTROL} />
              </label>
              <div className="flex items-center justify-between sm:col-span-2">
                <span className="flex items-center gap-1.5 text-xs text-ink-3">
                  <ShieldCheck className="h-3.5 w-3.5 text-tide" aria-hidden="true" />
                  Audit-logged with closure owner
                </span>
                <SubmitButton className="rounded-[var(--radius-sm)] bg-accent px-3.5 py-2 text-xs font-semibold text-accent-fg hover:bg-accent-hover">
                  Log quality incident
                </SubmitButton>
              </div>
            </form>

            {incidents.length === 0 ? (
              <p className="text-sm text-ink-3">No quality incidents recorded for this facility.</p>
            ) : (
              <ul className="space-y-2">
                {incidents.map((inc) => (
                  <li key={inc.id} className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-sm)] border border-line bg-sunken px-3 py-2.5 text-sm">
                    <div>
                      <p className="font-medium text-ink">{inc.title}</p>
                      <p className="font-mono text-xs tabular-nums text-ink-3">
                        Severity: {inc.severity} · Occurred {formatDay(inc.occurred_at)}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge status={inc.status} />
                      {inc.status !== "closed" && inc.request_id && (
                        <form action={upsertQualityIncident} className="flex flex-wrap items-center gap-2">
                          <input type="hidden" name="requestId" value={inc.request_id} />
                          <input type="hidden" name="title" value={inc.title} />
                          <input type="hidden" name="severity" value={inc.severity} />
                          <input type="hidden" name="occurredAt" value={inc.occurred_at} />
                          <select name="status" aria-label={`New status for ${inc.title}`} defaultValue={inc.status === "open" ? "investigating" : "closed"} className={`${CONTROL} sm:w-auto`}>
                            <option value="investigating">Investigating</option>
                            <option value="closed">Closed</option>
                          </select>
                          <SubmitButton className="rounded-[var(--radius-sm)] border border-line-strong bg-raised px-3 py-2 text-xs font-semibold text-ink hover:bg-hover">
                            Update status
                          </SubmitButton>
                        </form>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </SectionCard>
        </>
      )}
    </div>
  );
}
