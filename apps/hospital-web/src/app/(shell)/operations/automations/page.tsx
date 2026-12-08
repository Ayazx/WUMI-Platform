import { formatTimestamp } from "@/lib/clinic-time";
import tableStyles from "@/components/ui/desk-table.module.css";
import { Banner } from "@/components/ui/banner";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { SubmitButton } from "@/components/ui/submit-button";
import { selectedFacility } from "@/lib/facility-context";
import { createServerSupabase } from "@/lib/supabase/server";
import { runAutomationSweep } from "./actions";
import {
  JOBS,
  countParam,
  durationLabel,
  jobHealth,
  jobLabel,
  runStatus,
  type JobSummary,
  type Tone,
} from "./health";

export const instant = false;

type RunRow = {
  id: string;
  job: string;
  trigger_source: string;
  dry_run: boolean;
  status: string;
  items_scanned: number;
  items_acted: number;
  error_code: string | null;
  started_at: string;
  finished_at: string;
};

type HistoryPayload = { ok: boolean; as_of: string; jobs: JobSummary[]; runs: RunRow[] };

const TONES: Record<Tone, string> = {
  neutral: "bg-raised text-ink-3 border-line-strong",
  active: "bg-warn-surface text-warn border-warn/35",
  done: "bg-success-surface text-success border-success/35",
  closed: "bg-danger-surface text-danger border-danger/35",
};

const TH = "px-4 py-3 font-medium";
const TD = "px-4 py-3 text-ink-2";
const control =
  "w-full rounded-[var(--radius-sm)] border border-line-strong bg-sunken px-3 py-2 text-sm text-ink";
const primaryButton =
  "w-fit rounded-[var(--radius-sm)] bg-accent px-3 py-2 text-sm font-semibold text-accent-fg hover:bg-accent-hover";
const outlineButton =
  "w-fit rounded-[var(--radius-sm)] border border-line-strong bg-raised px-3 py-2 text-sm font-semibold text-ink";

const errorCopy: Record<string, string> = {
  not_authorized: "Automation controls need a clinic, hospital or super admin role at the active facility.",
  invalid_argument: "Choose a job and a run mode.",
  confirm_required: "Tick the confirmation box before a real run. A dry run needs no confirmation.",
  rate_limited: "Too many manual sweeps in the last hour. The hourly scheduler keeps running.",
};

const TRIGGERS: Record<string, string> = { cron: "Hourly schedule", scheduler: "Scheduler call", manual: "Manual" };

function Badge({ label, tone }: { label: string; tone: Tone }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.06em] ${TONES[tone]}`}
    >
      <span aria-hidden="true" className="h-1.5 w-1.5 shrink-0 rounded-full bg-current" />
      {label}
    </span>
  );
}

function stamp(value: string | null) {
  return value ? formatTimestamp(value) : "—";
}

function plural(n: number, word: string) {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}

export default async function OperationsAutomationsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const supabase = await createServerSupabase();
  const [facility, query] = await Promise.all([selectedFacility(supabase), searchParams]);
  const res = facility
    ? await supabase.rpc("api_list_automation_worker_runs", { p_facility_id: facility.id })
    : null;
  const history = res && !res.error ? (res.data as HistoryPayload) : null;

  const acted = countParam(query.acted);
  const scanned = countParam(query.scanned);
  const failed = countParam(query.failed) ?? 0;
  const skipped = countParam(query.skipped) ?? 0;
  const result =
    (query.ok === "dry" || query.ok === "real") && acted !== null && scanned !== null
      ? `${query.ok === "dry" ? "Dry run finished: nothing was written." : "Sweep finished."} ` +
        `${plural(scanned, "item")} checked, ${acted} ${query.ok === "dry" ? "would be acted on" : "acted on"}` +
        `${failed ? `, ${plural(failed, "job")} failed` : ""}${skipped ? `, ${plural(skipped, "job")} skipped` : ""}.`
      : null;

  return (
    <div className="space-y-5">
      <PageHeader
        backHref="/operations"
        backLabel="Back to operations"
        title="Automation workers"
        subtitle={facility?.name}
      />

      {query.err && (
        <Banner tone="warn">{errorCopy[query.err] ?? "The sweep could not be confirmed. Try again shortly."}</Banner>
      )}
      {result && <Banner tone={failed ? "warn" : "success"}>{result}</Banner>}

      {!history ? (
        <Banner tone="warn">
          Select an active facility where you are a clinic, hospital or super admin to see automation workers.
        </Banner>
      ) : (
        <>
          <SectionCard
            title="Job health"
            titleId="automation-health"
            description="Each job runs every hour for this facility. Overlapping runs skip rather than act twice."
          >
            <ul className="grid gap-3 sm:grid-cols-2">
              {JOBS.map((meta) => {
                const job = history.jobs.find((j) => j.job === meta.id);
                const health = job ? jobHealth(job, Date.parse(history.as_of)) : { label: "Never run", tone: "neutral" as const };
                return (
                  <li key={meta.id} className="space-y-2 rounded-[var(--radius-md)] border border-line bg-raised p-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="text-sm font-semibold text-ink">{meta.label}</h3>
                        <p className="font-mono text-xs text-ink-3">{meta.contracts}</p>
                      </div>
                      <Badge label={health.label} tone={health.tone} />
                    </div>
                    <p className="text-xs text-ink-2">{meta.description}</p>
                    <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs text-ink-2">
                      <dt>Last run</dt>
                      <dd className="font-mono tabular-nums">{stamp(job?.last_run_at ?? null)}</dd>
                      <dt>Last real success</dt>
                      <dd className="font-mono tabular-nums">{stamp(job?.last_success_at ?? null)}</dd>
                      <dt>Runs / failures (24 h)</dt>
                      <dd className="font-mono tabular-nums">
                        {job?.runs_24h ?? 0} / {job?.failures_24h ?? 0}
                      </dd>
                      <dt>Items acted on (24 h)</dt>
                      <dd className="font-mono tabular-nums">{job?.acted_24h ?? 0}</dd>
                      {job?.last_error_code && (
                        <>
                          <dt>Last error code</dt>
                          <dd className="font-mono">{job.last_error_code}</dd>
                        </>
                      )}
                    </dl>
                  </li>
                );
              })}
            </ul>
          </SectionCard>

          <SectionCard
            title="Run a sweep now"
            titleId="automation-run"
            description="Start with a dry run: it counts what would change and writes nothing except its run record."
          >
            <form action={runAutomationSweep} className="grid gap-4">
              <label className="grid gap-1 text-sm font-medium text-ink-2 sm:max-w-md">
                Job
                <select name="job" className={control} defaultValue="all" required>
                  <option value="all">All four jobs</option>
                  {JOBS.map((j) => (
                    <option key={j.id} value={j.id}>
                      {j.label} ({j.contracts})
                    </option>
                  ))}
                </select>
              </label>
              <fieldset className="grid gap-2">
                <legend className="mb-1 text-sm font-semibold text-ink">Real run confirmation</legend>
                <label className="flex items-start gap-2 text-sm text-ink-2">
                  <input type="checkbox" name="confirm" value="yes" className="mt-0.5 h-4 w-4" />
                  I understand a real run escalates alerts, notifies staff and creates follow-up tasks.
                </label>
              </fieldset>
              <div className="flex flex-wrap gap-2">
                <SubmitButton className={primaryButton} name="mode" value="dry">
                  Dry run
                </SubmitButton>
                <SubmitButton className={outlineButton} name="mode" value="real">
                  Run for real
                </SubmitButton>
              </div>
            </form>
          </SectionCard>

          <SectionCard title="Run history" titleId="automation-history" description="Latest 100 runs. Records cannot be edited or deleted." noPadding>
            {!history.runs.length ? (
              <p className="p-5 text-sm text-ink-2">No runs recorded yet. The hourly schedule will add the first ones.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className={`${tableStyles.table} w-full border-collapse text-left text-sm`}>
                  <caption className="sr-only">Automation worker runs, newest first</caption>
                  <thead>
                    <tr>
                      <th scope="col" className={TH}>Started</th>
                      <th scope="col" className={TH}>Job</th>
                      <th scope="col" className={TH}>Trigger</th>
                      <th scope="col" className={TH}>Mode</th>
                      <th scope="col" className={TH}>Status</th>
                      <th scope="col" className={TH}>Checked</th>
                      <th scope="col" className={TH}>Acted</th>
                      <th scope="col" className={TH}>Duration</th>
                      <th scope="col" className={TH}>Error code</th>
                    </tr>
                  </thead>
                  <tbody>
                    {history.runs.map((run) => {
                      const status = runStatus(run.status);
                      return (
                        <tr key={run.id}>
                          <td data-label="Started" className={`${TD} font-mono tabular-nums`}>{stamp(run.started_at)}</td>
                          <td data-label="Job" className={TD}>{jobLabel(run.job)}</td>
                          <td data-label="Trigger" className={TD}>{TRIGGERS[run.trigger_source] ?? run.trigger_source}</td>
                          <td data-label="Mode" className={TD}>{run.dry_run ? "Dry run" : "Real"}</td>
                          <td data-label="Status" className={TD}><Badge label={status.label} tone={status.tone} /></td>
                          <td data-label="Checked" className={`${TD} font-mono tabular-nums`}>{run.items_scanned}</td>
                          <td data-label="Acted" className={`${TD} font-mono tabular-nums`}>
                            {run.items_acted}
                            {run.dry_run && <span className="sr-only"> (would act)</span>}
                          </td>
                          <td data-label="Duration" className={`${TD} font-mono tabular-nums`}>
                            {durationLabel(run.started_at, run.finished_at)}
                          </td>
                          <td data-label="Error code" className={`${TD} font-mono`}>{run.error_code ?? "—"}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </SectionCard>
        </>
      )}
    </div>
  );
}
