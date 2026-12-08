import { Banner } from "@/components/ui/banner";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { SubmitButton } from "@/components/ui/submit-button";
import { ResultFlag } from "@/components/ui/result-flag";
import { controlClass, primaryButtonClass } from "@/components/pharmacy/copy";
import { refusal } from "@/lib/errors";
import { selectedFacility, selectedFacilityDetail } from "@/lib/facility-context";
import { createServerSupabase } from "@/lib/supabase/server";
import { acknowledgeResult, recordResultFollowUp } from "./actions";

type CriticalResult = {
  alert_id: string;
  patient_app_id: string | null;
  patient_name: string | null;
  test: string | null;
  status: string;
  ack_due_at: string | null;
  acknowledged_at: string | null;
  follow_up_recorded_at: string | null;
  follow_up_action: string | null;
  can_act: boolean;
  critical_values: Array<{
    observation_id: string;
    analyte: string | null;
    value: string | null;
    unit: string | null;
    interpretation: string | null;
  }> | null;
};

type OrderResult = {
  report_id: string; status: string; issued_at: string | null; test: string | null; priority: string | null; lab: string | null;
  patient: { app_id: string | null; name: string | null };
  results: { name: string | null; value: string | null; unit: string | null; low: number | null; high: number | null; flag: string | null; status: string }[];
};
const REPORT_STATUS: Record<string, string> = { final: "Final", amended: "Amended", corrected: "Corrected", appended: "Appended" };

const pageLimit = 50;

function displayTime(value: string | null, timeZone: string | undefined) {
  if (!value) return "Not recorded";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "Not available";
  return new Intl.DateTimeFormat("en-PK", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone,
  }).format(parsed);
}

export default async function CriticalResultsPage({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string; err?: string }>;
}) {
  const [query, client] = await Promise.all([searchParams, createServerSupabase()]);
  const facility = await selectedFacility(client);
  const { data, error } = facility
    ? await client.rpc("api_list_critical_follow_up_queue", { p_organization_id: facility.organization_id, p_limit: pageLimit })
    : { data: null, error: null };
  const items = (Array.isArray(data?.items) ? data.items : []) as CriticalResult[];
  // FB-D26: the ordering clinician's own released reports, readable after the visit is signed.
  const mine = facility ? await client.rpc("api_list_my_order_results", { p_organization_id: facility.organization_id, p_limit: 20 }) : null;
  const myResults = (Array.isArray(mine?.data?.items) ? mine.data.items : []) as OrderResult[];
  const timeZone = facility ? (await selectedFacilityDetail(client))?.timezone : undefined;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Critical result follow-up"
        subtitle="Acknowledge receipt and record the clinical action separately."
        backHref="/worklist"
        backLabel="Clinical worklist"
      />
      {query.err && (
        <Banner tone="danger">
          {query.err === "critical_follow_up_changed"
            ? "This alert has changed. Review the latest result before recording an action."
            : refusal(query.err)}
        </Banner>
      )}
      {query.ok === "acknowledged" && <Banner tone="success">Receipt acknowledged. Record clinical follow-up after the action is taken.</Banner>}
      {query.ok === "recorded" && <Banner tone="success">Clinical follow-up recorded.</Banner>}
      {!facility ? (
        <Banner tone="warn">Choose the facility you are working at with Switch facility at the top, then its critical results appear here.</Banner>
      ) : error ? (
        <Banner tone="danger">{refusal(error.message)}</Banner>
      ) : (
        <SectionCard title="Recent critical alerts">
          {items.length === pageLimit && (
            <p className="mb-3 text-sm text-ink-3">Showing the most recent {pageLimit} alerts. Older alerts may exist.</p>
          )}
          {items.length === 0 && <p className="text-sm text-ink-3">No critical alerts are visible for this facility.</p>}
          {items.map((item) => (
            <article key={item.alert_id} className="space-y-3 border-b border-line py-4 last:border-b-0">
              <h3 className="font-semibold text-ink">{item.test ?? "Diagnostic result"}</h3>
              <p className="text-sm text-ink-3">{[item.patient_name, item.patient_app_id].filter(Boolean).join(" · ")}</p>
              <p className="text-sm">
                {item.acknowledged_at
                  ? `Acknowledged ${displayTime(item.acknowledged_at, timeZone)}`
                  : `Awaiting acknowledgement · Due ${displayTime(item.ack_due_at, timeZone)}`}
              </p>
              {item.can_act && (item.critical_values?.length ? (
                <dl className="grid gap-1 text-sm">
                  {item.critical_values.map((reading) => (
                    <div key={reading.observation_id} className="flex flex-wrap gap-2">
                      <dt className="font-medium">{reading.analyte ?? "Analyte"}</dt>
                      <dd className="flex flex-wrap items-center gap-2 tabular-nums">{[reading.value, reading.unit].filter(Boolean).join(" ") || "Value unavailable"}{reading.interpretation && <ResultFlag flag={reading.interpretation} />}</dd>
                    </div>
                  ))}
                </dl>
              ) : <p className="text-sm text-ink-3">Review the current report before taking clinical action.</p>)}
              {item.follow_up_recorded_at && (
                <div className="space-y-1 text-sm">
                  <p>Action recorded {displayTime(item.follow_up_recorded_at, timeZone)}</p>
                  {item.follow_up_action && <p className="whitespace-pre-wrap break-words">{item.follow_up_action}</p>}
                </div>
              )}
              {item.can_act && item.status !== "acknowledged" && (
                <form action={acknowledgeResult}>
                  <input type="hidden" name="alertId" value={item.alert_id} />
                  <SubmitButton className={primaryButtonClass}>Acknowledge receipt</SubmitButton>
                </form>
              )}
              {item.can_act && item.acknowledged_at && !item.follow_up_recorded_at && (
                <form action={recordResultFollowUp} className="grid gap-2">
                  <input type="hidden" name="alertId" value={item.alert_id} />
                  <input type="hidden" name="acknowledgedAt" value={item.acknowledged_at} />
                  <label className="grid gap-1 text-sm font-medium text-ink-2">
                    Clinical action taken
                    <textarea
                      name="action"
                      required
                      minLength={10}
                      maxLength={4000}
                      rows={3}
                      className={controlClass}
                    />
                  </label>
                  <div><SubmitButton className={primaryButtonClass}>Record follow-up</SubmitButton></div>
                </form>
              )}
            </article>
          ))}
        </SectionCard>
      )}
      {facility && !mine?.error && (
        <SectionCard title="Results for your orders" description="Released reports for tests you ordered here in the last 30 days, including after the visit is signed.">
          {myResults.length === 0 && <p className="text-sm text-ink-3">No released results for your orders yet.</p>}
          {myResults.map((r) => (
            <article key={r.report_id} className="space-y-2 border-b border-line py-4 last:border-b-0">
              <h3 className="flex flex-wrap items-center gap-2 font-semibold text-ink">
                {r.test ?? "Lab report"}
                <span className="rounded border border-line-strong px-2 py-0.5 text-xs font-semibold text-ink-2">{REPORT_STATUS[r.status] ?? r.status}</span>
                {r.priority === "stat" && <span className="rounded border border-warn/40 px-2 py-0.5 text-xs font-semibold text-warn">STAT</span>}
              </h3>
              <p className="text-sm text-ink-3">{[r.patient.name, r.patient.app_id, r.lab, r.issued_at && `released ${displayTime(r.issued_at, timeZone)}`].filter(Boolean).join(" · ")}</p>
              <dl className="grid gap-1 text-sm">
                {r.results.map((o, i) => (
                  <div key={i} className="flex flex-wrap items-center gap-2">
                    <dt className="min-w-0 break-words font-medium text-ink-2">{o.name ?? "Analyte"}</dt>
                    <dd className="flex flex-wrap items-center gap-2 tabular-nums text-ink">
                      {[o.value, o.unit].filter(Boolean).join(" ") || "Value unavailable"}
                      {(o.low != null || o.high != null) && <span className="text-xs text-ink-3">({o.low ?? "—"}–{o.high ?? "—"})</span>}
                      {o.flag && <ResultFlag flag={o.flag} />}
                    </dd>
                  </div>
                ))}
              </dl>
            </article>
          ))}
        </SectionCard>
      )}
    </div>
  );
}
