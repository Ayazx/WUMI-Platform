# Production Operations

Doc ID: WUMI-OPS-003 · v1.0 · Status: nothing is in production. This is the
launch checklist and the operating contract.

## 1. Launch gate (all required)

| # | Requirement | State |
|---|---|---|
| 1 | Structured logs with a correlation id | absent |
| 2 | Error tracking, no PHI | absent |
| 3 | Four dashboards, five alerts | absent |
| 4 | Backup + restore rehearsal | absent |
| 5 | Kill switch to freeze writes | absent |
| 6 | CI on both repos | absent |
| 7 | Session revocation | absent |
| 8 | Receipt for every payment | absent |
| 9 | Retention policy | absent |
| 10 | Named on-call owner | absent |

A facility cannot be supported with fewer than these. Each maps to a gap id in
`13-ROADMAP/ARCHITECTURAL-GAPS.md`.

## 2. Environments

| Env | Data | Access |
|---|---|---|
| local | seeded synthetic | developer |
| staging | synthetic | engineering |
| production | real PHI | least privilege, MFA, audited |

- **PO-01** No real PHI outside production.
- **PO-02** Production credentials are not in a developer's `.env`.
- **PO-03** A migration runs on staging and passes `supabase test db` before
  production.

## 3. Routine operations

| Task | Cadence | Owner |
|---|---|---|
| Backup verification | monthly (quarterly restore) | eng |
| Dependency audit | per release | eng |
| Access review | quarterly | founder |
| Retention job review | monthly | eng |
| Incident postmortem follow-up | within 7 days | owner |
| Capacity review | monthly | eng |

## 4. Change safety

- **PO-04** A schema change is additive and reversible by a follow-up migration,
  not by an edit.
- **PO-05** A destructive migration requires a backup taken immediately before.
- **PO-06** A feature flag guards any change that alters a clinical workflow, so
  it can be turned off without a deploy `[PENDING — no flag system exists]`.
- **PO-07** Deploys happen outside clinic hours where the facility is live.

## 5. Kill switch design (to build)

One table, one row per facility: `writes_frozen boolean`, `reason`, `frozen_by`,
`frozen_at`. Every write RPC checks it after authority and before mutation, and
raises `writes_frozen`. Reads continue. Unfreezing is an audited admin action
with a reason.

This is required by the incident runbooks (`08-SECURITY-AND-PRIVACY/
INCIDENT-RESPONSE.md` §3) and does not exist (G-52).

## 6. Capacity (unknown)

No load test exists, so no capacity number is claimed. The plan is in
`09-QUALITY-ASSURANCE/PERFORMANCE-TESTING.md` §4. Until then, "it handles a
clinic" is an assumption.
