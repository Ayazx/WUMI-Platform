import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  JOBS,
  STALE_AFTER_MS,
  countParam,
  durationLabel,
  jobHealth,
  parseSweepRequest,
  runStatus,
  summarizeRuns,
} from "../src/app/(shell)/operations/automations/health.ts";

const NOW = Date.parse("2026-12-06T12:00:00Z");
const ago = (ms) => new Date(NOW - ms).toISOString();
const job = (overrides = {}) => ({
  job: "critical_lab_sla",
  last_run_at: ago(10 * 60_000),
  last_status: "succeeded",
  last_dry_run: false,
  last_error_code: null,
  last_success_at: ago(10 * 60_000),
  runs_24h: 24,
  failures_24h: 0,
  acted_24h: 3,
  ...overrides,
});

test("the monitor covers exactly the four worker jobs and their contracts", () => {
  assert.deepEqual(
    JOBS.map((j) => j.id),
    ["critical_lab_sla", "dental_recalls_and_handoffs", "consultation_followups", "downtime_and_stale_holds"],
  );
  assert.deepEqual(
    JOBS.flatMap((j) => j.contracts.split(" · ")).sort(),
    ["A04", "A09", "A11", "A12", "A14", "A18"],
  );
});

test("job health: never run, failing, stale, degraded, healthy", () => {
  assert.equal(jobHealth(job({ last_run_at: null, last_status: null, last_success_at: null }), NOW).state, "never_run");
  assert.equal(jobHealth(job({ last_status: "failed", last_error_code: "sqlstate_22p02" }), NOW).state, "failing");
  assert.equal(jobHealth(job({ last_success_at: ago(STALE_AFTER_MS + 1) }), NOW).state, "stale");
  assert.equal(jobHealth(job({ last_success_at: null, last_dry_run: true }), NOW).state, "stale");
  assert.equal(jobHealth(job({ last_status: "skipped_locked" }), NOW).state, "degraded");
  assert.equal(jobHealth(job({ failures_24h: 1 }), NOW).state, "degraded");
  const healthy = jobHealth(job(), NOW);
  assert.deepEqual(healthy, { state: "healthy", label: "Healthy", tone: "done" });
});

test("run status labels never crash on an unknown status", () => {
  assert.equal(runStatus("skipped_frozen").label, "Skipped: facility frozen");
  assert.deepEqual(runStatus("something_new"), { label: "something new", tone: "neutral" });
});

test("a real sweep must be confirmed, a dry run never needs it", () => {
  assert.deepEqual(parseSweepRequest({ job: "all", mode: "dry", confirm: null }), { ok: true, job: "all", dryRun: true });
  assert.deepEqual(parseSweepRequest({ job: "all", mode: "real", confirm: null }), { ok: false, reason: "confirm_required" });
  assert.deepEqual(parseSweepRequest({ job: "consultation_followups", mode: "real", confirm: "yes" }), {
    ok: true,
    job: "consultation_followups",
    dryRun: false,
  });
  for (const input of [
    { job: "drop_table", mode: "dry", confirm: null },
    { job: null, mode: "dry", confirm: null },
    { job: "all", mode: "maybe", confirm: "yes" },
  ]) {
    assert.deepEqual(parseSweepRequest(input), { ok: false, reason: "invalid_argument" });
  }
});

test("sweep summaries count only successful actions", () => {
  const summary = summarizeRuns([
    { job: "critical_lab_sla", status: "succeeded", items_scanned: 4, items_acted: 1 },
    { job: "consultation_followups", status: "failed", items_scanned: 2, items_acted: 0 },
    { job: "dental_recalls_and_handoffs", status: "skipped_locked", items_scanned: 0, items_acted: 0 },
    { job: "downtime_and_stale_holds", status: "succeeded", items_scanned: 3, items_acted: 2 },
  ]);
  assert.deepEqual(summary, { runs: 4, scanned: 9, acted: 3, failed: 1, skipped: 1 });
});

test("query-string counts are small integers or nothing", () => {
  assert.equal(countParam("12"), 12);
  for (const bad of [undefined, "", "-1", "1e3", "<script>", "1234567"]) assert.equal(countParam(bad), null);
});

test("duration labels", () => {
  assert.equal(durationLabel("2026-12-06T12:00:00.000Z", "2026-12-06T12:00:00.250Z"), "250 ms");
  assert.equal(durationLabel("2026-12-06T12:00:00Z", "2026-12-06T12:00:02.5Z"), "2.5 s");
  assert.equal(durationLabel("2026-12-06T12:00:02Z", "2026-12-06T12:00:00Z"), "—");
});

test("automation route stays log-free and calls only the two worker RPCs", () => {
  const dir = new URL("../src/app/(shell)/operations/automations/", import.meta.url);
  const sources = ["page.tsx", "actions.ts", "health.ts"].map((f) => readFileSync(new URL(f, dir), "utf8"));
  for (const source of sources) assert.doesNotMatch(source, /console\.|#[0-9a-fA-F]{3,8}\b/);
  const rpcs = sources.join("\n").match(/rpc\("([a-z_]+)"/g) ?? [];
  assert.deepEqual([...new Set(rpcs)].sort(), [
    'rpc("api_list_automation_worker_runs"',
    'rpc("api_run_facility_automation_sweep"',
  ]);
});
