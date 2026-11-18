# Performance baseline — first measured numbers (2026-11-18)

**Status:** measured, not proposed. This document is new; it does not overwrite
`constitution/09-QUALITY-ASSURANCE/PERFORMANCE-TESTING.md`, which remains the standards document.

## What was measured

The only zero-write read endpoint identified as safe to load-test locally:
`POST /rest/v1/rpc/api_list_specialties` on the local Supabase API (`127.0.0.1:64321`).

Why this endpoint:
- `STABLE`, anon-granted, rate-limit exempt (pinned in `…0179_read_limits_gate.sql`).
- No audit row, no rate-limit counter, no PHI; returns the published specialties catalogue (8,815 bytes).
- A warm-up `curl` confirmed HTTP 200 and a non-empty body before ApacheBench ran.

It is **not** a clinical hot-path measurement. It establishes that a repeatable harness exists and that
the local stack has a measurable latency floor.

## Method

Tool: ApacheBench 2.3 (`ab`), already installed. Raw per-request TSV from `-g`, percentiles computed
from the `ttime` column using nearest-rank `ceil(p*n)-1` on the sorted samples (ApacheBench's own
summary uses `int(n*p)`, so a few ms difference between the two is expected) (server+network milliseconds). Two runs: 200 requests at concurrency 1, then
200 at concurrency 20, keep-alive on. Exact harness:
`apps/hospital-web/scripts/perf-baseline.sh`. Raw artifacts: `docs/operations/perf-runs/<timestamp>/`
(`ab-c1.tsv`, `ab-c20.tsv`, `sample.json`, `summary.json`, command output).

## Results

| Run | n | p50 | p95 | p99 | max | Failed | Non-2xx | Duration |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Concurrency 1 | 200 | 8 ms | **16 ms** | 25 ms | 31 ms | 0 | 0 | 1.848 s |
| Concurrency 20 | 200 | 37 ms | **176 ms** | 232 ms | 252 ms | 0 | 0 | 0.524 s |

## Interpretation and limits

- Loopback RTT is near zero: these are **floors**, not clinic-LAN or hosted p95. Do not compare them
  to the 800 ms / 1.5 s proposed budgets as if they were equivalent environments.
- Concurrency 20 raises p95 11× (16 → 176 ms). The bottleneck is most likely the single local Kong +
  PostgREST + Postgres stack on one machine; this is a hypothesis, not a measured attribution.
- No clinical RPC was benchmarked: those are VOLATILE and audit their reads, so load-testing them
  would write `audit_log` and rate-limit rows. A staging environment with disposable audit data is
  required before measuring them.
- No emulator, physical device, real user, hosted project or production traffic was involved.
- The harness validates only HTTP status and body size, not every response body; `sample.json` is the
  body probe.

## Reproduce

```
cd /Users/mac/Founder-OS/WUMI/wumi-platform/apps/hospital-web
./scripts/perf-baseline.sh
```

Requires the local Supabase stack on `:64321` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` in `.env.local`.
No database reset is needed; the target performs no writes.

## Follow-up bottlenecks (ordered)

1. Measure clinical reads on a disposable staging database before setting any real p95 budget.
2. Attribute the concurrency-20 increase across Kong, PostgREST and Postgres with per-layer timing.
3. Measure facility switching and `perm_catalog` reads; that 300/hour ceiling is now charged on every
   shell render and action, and exhaustion is fail-closed `not_authorized`.
