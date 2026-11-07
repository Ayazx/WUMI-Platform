# Observability

Doc ID: WUMI-OPS-001 · v1.0 · Status: **mostly absent**. This document states
what exists, what does not, and the minimum bar before a paying facility.

## 1. What exists today

| Signal | Where | Usable? |
|---|---|---|
| Clinical/financial audit trail | `authz.audit_log` (append-only) | yes — it is the primary forensic record |
| Provider notification ledger | `provider_notification_ledger` | partial |
| Security events | `security_event_rpc` + tests | partial |
| Request logs | Next.js stdout / Supabase container logs | ephemeral, not searchable |
| Database logs | Docker stdout | ephemeral |

That is it. There is no metrics store, no tracing, no error tracker, no alerting,
no dashboard, and no correlation id propagated from a browser click to an RPC.

## 2. What is deliberately true

- **OBS-01** `authz.audit_log` is the system of record for "who changed what".
  Any observability tool is secondary to it. Losing the audit log is a data-loss
  incident; losing a metrics series is not.
- **OBS-02** No PHI in logs, ever. A log line may contain a record id, a facility
  id, an RPC name, a refusal code, a duration. It may not contain a name, CNIC,
  phone, note text, result value, or medication name.
- **OBS-03** A refusal (`P0001`) is logged at info, not error. It is expected
  behaviour; paging on it trains people to ignore alerts.

## 3. Minimum bar before a paying facility (proposed)

1. **Correlation id**: generate at the edge (`x-request-id`), pass to every RPC
   as a header, store on the audit row. Without it, a support call cannot be
   traced.
2. **Structured logs**: JSON with `ts, level, request_id, route, rpc, actor_id,
   facility_id, outcome, ms`. One line per request.
3. **Error tracking**: one tool (Sentry or equivalent), no PHI in payloads,
   source maps uploaded at build.
4. **Four dashboards**: RPC latency p50/p95 per route · refusal counts by code ·
   failed writes and dead letters · login/MFA failure rate.
5. **Five alerts**: RPC error rate > 5% for 5 min · p95 > 3× budget for 10 min ·
   any audit-write failure · auth failure spike · database connections > 80%.
6. **Uptime check** on the workstation and the API host from outside the VPC.

Each alert needs a named owner and a runbook line. An alert nobody owns is noise.

## 4. Metrics worth measuring (and why)

| Metric | Why it matters clinically |
|---|---|
| `dispense.refusals` by code | a rising `contraindicated_blocked` rate means either a data problem or a workflow problem |
| `encounter.sign` latency p95 | clinicians abandon slow signing mid-consult |
| `invoice.issue` failures | money not collected at the desk |
| `lookup.not_found` rate | a high rate means the desk is guessing identities |
| `payment` vs `rails_entries` mismatch | ledger drift, must always be zero |
| MFA challenge failure rate | lockout risk for an entire shift |

## 5. Incident handling (minimum)

- **Severity 1** wrong-patient data exposure, ledger corruption, or total outage:
  stop writes, preserve logs, notify founder, written postmortem within 72 h.
- **Severity 2** a workflow broken for one role: workaround documented at the
  desk, fix within the week.
- **Severity 3** degraded performance or a cosmetic defect: normal backlog.

A postmortem states: what happened, what the user saw, the detection gap, the
fix, and the test that now prevents it. No blame, no vagueness, no "human error"
as a root cause.

## 6. Honest status line

Until §3 items 1–3 exist, Wumi can be operated by its founders and cannot be
supported for a third party. That is a launch gate, not a nice-to-have — it is
tracked as part of G-05/G-08 in `13-ROADMAP/ARCHITECTURAL-GAPS.md`.
