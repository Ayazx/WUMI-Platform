# Reliability Standards

Doc ID: WUMI-ENG-006 · v1.0 · Owner: engineering. Companion to
`09-QUALITY-ASSURANCE/ACCEPTANCE-THRESHOLDS.md` §5.

## 1. The design assumption

Every subsystem is built assuming: networks fail, the database restarts, a
provider times out, a phone dies mid-write, a queue is interrupted, a
transaction is partial, and a user closes the app without saving.

A workflow that only works when everything is healthy is a demo, not a feature.

## 2. Failure modes per critical workflow

| Workflow | What can fail | Current behaviour | Required behaviour | Gap |
|---|---|---|---|---|
| Staff sign-in | TOTP clock drift, GoTrue down | error page | "cannot reach sign-in, retry" with a retry button | G-55 |
| Reception lookup | RPC timeout, CNIC typo | banner with code | retry + "check the digits" hint | G-29 |
| Book a slot | slot taken between read and write | `conflict` refusal | offer the next free slot inline | G-56 |
| Arrive a patient | encounter create fails after status change | **atomic** — `api_arrive_appointment` runs in one transaction, guards `status IN ('booked','arrived')`, and returns `not_arrivable` rather than half-applying | unchanged | ✅ verified in the function body |
| Encounter save | network drop mid-submit | user must retype | draft preserved locally, resubmit | G-12 |
| Issue an invoice | duplicate submit | second issue refuses (`issued`) | idempotent by invoice id | partial |
| Record a payment | retry after timeout | **could double-charge** | idempotency key (G-32) | **G-32** |
| Claim a lab order | two techs claim at once | one wins (`already_claimed`) | refresh list automatically | G-58 |
| Dispense | step-up expired | refusal | re-prompt password inline | G-59 |
| Offline identity edit | replay after crash | idempotency key replays once | unchanged | ✅ |
| Any read | Postgres restart | 500 | retry once, then a clear message | G-55 |

One row in that table is dangerous rather than merely annoying: **G-32** — a
retried payment is a financial error. It is a release blocker for a paying
facility. The arrive path was inspected rather than assumed: it is atomic and
resumable, and is recorded as verified.

## 3. Retry policy

- **RL-01** Retries are allowed only for idempotent operations or operations
  carrying an idempotency key.
- **RL-02** Backoff is capped exponential with jitter; the offline queue already
  does this (`retry_at`, attempt cap, dead-letter).
- **RL-03** No retry loop on a refusal (`P0001`). A refusal is an answer, not a
  transient failure. Retrying a `contraindicated_blocked` dispense is a bug.
- **RL-04** A retry must be visible to the user if it takes longer than 2 s.
- **RL-05** A dead-lettered operation is surfaced, never dropped.

## 4. Idempotency

| Operation | Key | Status |
|---|---|---|
| Offline outbox replay | client UUID | ✅ implemented |
| `api_record_payment` | none | ❌ G-32 |
| `api_create_invoice` | none (duplicate drafts possible) | ⚠️ acceptable — a draft is not money |
| `api_issue_invoice` | invoice id (state machine) | ✅ natural key |
| `api_book_appointment` | slot uniqueness | ✅ constraint |
| `api_dispense_medication` | prescription id + claim | ✅ state machine |

## 5. Degradation rules

- **RL-06** With every integration adapter down, a facility can still register,
  book, encounter, order, dispense, bill, and take payment. Integrations are
  additive.
- **RL-07** With the database down, the workstation says so plainly and offers
  retry. It never shows stale clinical data as if it were live.
- **RL-08** With the AI gateway down, every clinical workflow still works. AI is
  never on the critical path.
- **RL-09** A read-only mode is not implemented. During a partial outage the
  correct action is to stop writes (G-52) rather than guess.

## 6. Backup, restore, RPO/RTO

**Status: not rehearsed.** No backup has been restored, no RPO is measured, and
no RTO is known. Stating anything else would be fiction.

Proposed targets (pending approval, from the thresholds registry):

| Objective | Target | Why |
|---|---|---|
| RPO clinical | ≤ 5 min | at most one consultation lost |
| RPO billing | ≤ 5 min | money must reconcile |
| RTO full restore | ≤ 4 h | a half-day of clinic downtime |
| Rehearsal | quarterly | an untested backup is a hope |
| Verification | restore into a scratch DB, run `supabase test db`, compare row counts on 6 key tables | proves the backup is *usable*, not just present |

- **RL-10** A backup is "verified" only after a restore and a test run against
  the restored copy.
- **RL-11** Restore procedure is scripted and committed, not tribal knowledge.
- **RL-12** Point-in-time recovery is required for production; snapshot-only is
  not sufficient for a 5-minute RPO.

## 7. Service objectives and error budget

Proposed: 99.5% monthly availability for the workstation write path. That is
≈ 3 h 39 m of allowed downtime per 30-day month. Consequences:

- When 50% of the monthly budget is spent, feature work pauses for reliability.
- When 100% is spent, only reliability work ships until the next month.
- An S1 incident consumes the whole month's budget by definition.

This is a policy decision, not a measurement — it needs founder sign-off.

## 8. What "reliable" must mean before a paying facility

1. Monitoring and alerting exist (OBS §3 items 1–3).
2. A restore has been performed and timed.
3. G-32 and G-57 are closed.
4. A kill switch exists to stop writes during an incident (G-52).
5. Error rate and latency are visible for the five critical workflows.
6. A dead-letter queue is visible to an operator.

None of these are true today. They are the reliability launch gate.
