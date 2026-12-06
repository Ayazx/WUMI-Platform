// Pure helpers for /operations/automations, kept free of imports so the unit test can load them.

export type JobId =
  | "critical_lab_sla"
  | "dental_recalls_and_handoffs"
  | "consultation_followups"
  | "downtime_and_stale_holds";

export type RunStatus = "succeeded" | "failed" | "skipped_locked" | "skipped_frozen";

export type JobSummary = {
  job: JobId;
  last_run_at: string | null;
  last_status: RunStatus | null;
  last_dry_run: boolean | null;
  last_error_code: string | null;
  last_success_at: string | null;
  runs_24h: number;
  failures_24h: number;
  acted_24h: number;
};

export type SweepRun = {
  job: JobId;
  status: RunStatus;
  items_scanned: number;
  items_acted: number;
};

export type Tone = "neutral" | "done" | "active" | "closed";
export type HealthState = "never_run" | "failing" | "stale" | "degraded" | "healthy";

export const JOBS: ReadonlyArray<{ id: JobId; label: string; contracts: string; description: string }> = [
  {
    id: "critical_lab_sla",
    label: "Critical lab SLA escalation",
    contracts: "A09",
    description: "Escalates unacknowledged critical lab results past the facility acknowledgement window.",
  },
  {
    id: "dental_recalls_and_handoffs",
    label: "Dental recalls, lab cases and handoffs",
    contracts: "A04 · A11",
    description: "Opens follow-up tasks for overdue recalls, dental lab cases at risk and handoffs left over 24 hours.",
  },
  {
    id: "consultation_followups",
    label: "Signed consultation follow-ups",
    contracts: "A12 · A14",
    description: "Turns the follow-up date on a signed consultation into a closed-loop task for the signer.",
  },
  {
    id: "downtime_and_stale_holds",
    label: "Downtime and stale pharmacy holds",
    contracts: "A18",
    description: "Surfaces lapsed or stale pharmacy safety holds and reconciliation after a facility freeze.",
  },
];

const JOB_IDS = new Set<string>(JOBS.map((j) => j.id));

/** The scheduler runs hourly; two missed ticks without a real success means the worker is stale. */
export const STALE_AFTER_MS = 2 * 60 * 60 * 1000;

const HEALTH: Record<HealthState, { label: string; tone: Tone }> = {
  never_run: { label: "Never run", tone: "neutral" },
  failing: { label: "Failing", tone: "closed" },
  stale: { label: "Stale", tone: "active" },
  degraded: { label: "Degraded", tone: "active" },
  healthy: { label: "Healthy", tone: "done" },
};

export function jobHealth(job: JobSummary, now: number): { state: HealthState; label: string; tone: Tone } {
  let state: HealthState;
  if (!job.last_run_at) state = "never_run";
  else if (job.last_status === "failed") state = "failing";
  else if (!job.last_success_at || now - Date.parse(job.last_success_at) > STALE_AFTER_MS) state = "stale";
  else if (job.last_status !== "succeeded" || job.failures_24h > 0) state = "degraded";
  else state = "healthy";
  return { state, ...HEALTH[state] };
}

const RUN_STATUS: Record<RunStatus, { label: string; tone: Tone }> = {
  succeeded: { label: "Succeeded", tone: "done" },
  failed: { label: "Failed", tone: "closed" },
  skipped_locked: { label: "Skipped: already running", tone: "active" },
  skipped_frozen: { label: "Skipped: facility frozen", tone: "active" },
};

export function runStatus(status: string): { label: string; tone: Tone } {
  return RUN_STATUS[status as RunStatus] ?? { label: status.replaceAll("_", " "), tone: "neutral" };
}

export function jobLabel(job: string): string {
  return JOBS.find((j) => j.id === job)?.label ?? job.replaceAll("_", " ");
}

export type SweepRequest =
  | { ok: true; job: JobId | "all"; dryRun: boolean }
  | { ok: false; reason: "invalid_argument" | "confirm_required" };

/** A real run must be confirmed; a dry run never writes, so it needs no confirmation. */
export function parseSweepRequest(input: { job: unknown; mode: unknown; confirm: unknown }): SweepRequest {
  const { job, mode, confirm } = input;
  if (typeof job !== "string" || (job !== "all" && !JOB_IDS.has(job))) return { ok: false, reason: "invalid_argument" };
  if (mode !== "dry" && mode !== "real") return { ok: false, reason: "invalid_argument" };
  if (mode === "real" && confirm !== "yes") return { ok: false, reason: "confirm_required" };
  return { ok: true, job: job as JobId | "all", dryRun: mode === "dry" };
}

export function summarizeRuns(runs: SweepRun[]) {
  return {
    runs: runs.length,
    scanned: runs.reduce((n, r) => n + r.items_scanned, 0),
    acted: runs.reduce((n, r) => n + (r.status === "succeeded" ? r.items_acted : 0), 0),
    failed: runs.filter((r) => r.status === "failed").length,
    skipped: runs.filter((r) => r.status === "skipped_locked" || r.status === "skipped_frozen").length,
  };
}

/** Only small non-negative integers from the query string reach the page copy. */
export function countParam(value: string | undefined): number | null {
  return value !== undefined && /^\d{1,6}$/.test(value) ? Number(value) : null;
}

export function durationLabel(startedAt: string, finishedAt: string): string {
  const ms = Date.parse(finishedAt) - Date.parse(startedAt);
  if (!Number.isFinite(ms) || ms < 0) return "—";
  return ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(1)} s`;
}
