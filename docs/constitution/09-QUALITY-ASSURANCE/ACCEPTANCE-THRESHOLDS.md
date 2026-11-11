# Acceptance Thresholds Registry

Doc ID: WUMI-QA-002 · v1.1 · Measured 2026-11-08 unless marked otherwise.
Status: **measured** rows are facts; **proposed** rows need founder approval
before they can fail a release.

## 1. How a threshold becomes real

A threshold has three states:

1. **Proposed** — a number with a rationale, not yet enforced.
2. **Enforced** — a command produces it and a gate reads it.
3. **Retired** — replaced; the replacement is linked.

A number that no command produces is a wish. Every enforced row below names the
command that measures it.

## 2. Schema and rule coverage

| Metric | Method | Baseline | Minimum to merge | Reject below | Freq |
|---|---|---|---|---|---|
| pgTAP assertions | `npx supabase test db` | 1254 | no decrease | any failure | per PR (CI) |
| pgTAP files executed | same (`Files=52`) | 52 | no decrease | any failure | per PR |
| pgTAP wallclock | same | 9 s | < 120 s | > 300 s | per PR |
| Migration replay | `supabase db reset` then test db | green | green | any failure | per PR |
| RLS coverage of PHI tables | `pg_policies` vs `pg_tables` | 60/60 | 100% | any uncovered PHI table | per PR |
| Audit-coverage gate | `audit_trigger_gate_test.sql` | green | green | any uncovered table | per PR |
| Cross-tenant negative tests | count of files asserting denial | 8 files | +1 per new PHI/money RPC | 0 for a new RPC | per PR |

## 3. Application correctness

| Metric | Method | Baseline | Minimum | Reject below | Freq |
|---|---|---|---|---|---|
| Dart tests | `flutter test` | 999 pass / 1 skip | no decrease | any failure | per PR |
| Workstation e2e | `npx playwright test` | 19 pass (7 smoke + 12 a11y) | no decrease | any failure | per PR |
| `npm run build` | `next build` | clean, ~6 s | clean | any type error | per PR |
| `flutter analyze` | `flutter analyze` | clean | clean | any error | per PR |
| `npm run lint` | `eslint` | clean | clean | any error | per PR |
| Routes with e2e coverage | count | 4 of 11 | 1 per route shipped | new route with 0 | per PR |
| Routes with axe pass | count | 12 of 12 except `/billing/[id]` (needs a dynamic id) | all patient/staff-facing | 0 on a new route | per PR |

## 4. Performance

Measured on the developer machine, seeded data (≈ tens of rows per table). These
are floors, not production numbers — the dataset is tiny.

| Metric | Method | Measured 2026-11-08 | Proposed budget (pending) |
|---|---|---|---|
| `count(*)` on a domain table | `explain (analyze)` | 0.12–0.19 ms | — |
| RPC round trip, local | `curl` to PostgREST | not measured | p95 < 120 ms |
| Reception lookup | Playwright trace | not measured | p95 < 800 ms |
| Queue board render | Playwright trace | not measured | p95 < 1.5 s |
| Encounter save | server action timing | not measured | p95 < 600 ms |
| Invoice issue | server action timing | not measured | p95 < 500 ms |
| Payment record | server action timing | not measured | p95 < 800 ms |
| Cold first load (desk) | Lighthouse, 4G throttle | not measured | < 2.5 s |
| Mobile cold start | Flutter integration test | not measured | < 3 s mid-range Android |
| Workstation JS (static) | `du -sh .next/static` | 824 KB total; largest chunk 224 KB | < 1.5 MB total | 
| Time to first byte, local | `curl -w` | not measured | < 200 ms |

**Reject conditions:** any route above 3× its budget for 10 minutes in
production; any interaction that blocks the UI for > 100 ms; a query without an
index on a table above 100k rows.

## 5. Reliability

| Metric | Proposed | Rationale | Status |
|---|---|---|---|
| Availability (workstation) | 99.5%/month | a clinic can tolerate ~3.6 h/month, not a day | proposed |
| Availability (patient app read) | 99.0%/month | read path degrades better than write | proposed |
| RPO (clinical writes) | ≤ 5 min | at most one consultation of re-typing | proposed |
| RPO (billing) | ≤ 5 min | money must reconcile | proposed |
| RTO (full restore) | ≤ 4 h | one working half-day | proposed |
| Restore rehearsal | quarterly | an untested backup is a hope | proposed |
| Error rate (5xx) | < 0.5% of requests | below this, the desk stops trusting the screen | proposed |
| Failed audit write | 0 tolerated | an unlogged clinical change is a release blocker | enforced by design |

None of these are measured today because there is no monitoring
(`10-OPERATIONS/OBSERVABILITY.md` §3) and no restore has been rehearsed. They
are listed so the absence is explicit.

## 6. Clinical safety thresholds (non-negotiable)

| Metric | Threshold | Consequence |
|---|---|---|
| Wrong-patient associations | 0 | release blocker; incident runbook 4 |
| Unaudited clinical or financial change | 0 | release blocker |
| Allergy/interaction override without a reason | 0 | release blocker |
| Unsigned result shown as final | 0 | release blocker |
| AI text shown as a signed fact | 0 | release blocker |
| Dispense without step-up | 0 | release blocker |
| PHI in a log line | 0 | release blocker |
| Duplicate patient created by a normal path | 0 | incident + design review |
| Unit mismatch accepted silently | 0 | release blocker |

These are binary. There is no "99% correct" for a wrong-patient association.

## 7. Explicit rejection criteria (what fails a change)

A change is rejected — not "approved with comments" — when any holds:

1. A rule it implements has no test that fails without it.
2. A refusal path was never exercised, so its message is unverified.
3. A new table lacks RLS, policies, or an audit-coverage entry.
4. A new clinical column is not `*_cipher`.
5. A new cross-facility RPC lacks `p_organization_id` or its negative test.
6. A new dependency has no one-line justification.
7. A money or clinical write bypasses an RPC.
8. A screen renders a refusal code without a human sentence.
9. A claim about the system in a doc, deck, or PR is contradicted by a command.
10. A test was deleted, skipped, or weakened to make the build pass.

## 8. What is measured today vs claimed

| Area | Measured | Claimed but unmeasured |
|---|---|---|
| Schema rules | ✅ 1218 assertions | — |
| App correctness | ✅ 999 Dart, 7 e2e | clinical workflow depth |
| Performance | ✅ DB floor only | every UI budget |
| Reliability | ❌ nothing | availability, RPO, RTO |
| Security | ✅ 8 isolation negatives | rate limiting, log hygiene |
| Accessibility | ❌ nothing | WCAG 2.2 AA |
| Clinical safety | ✅ safety checks in pgTAP | real-world error rate |

The bottom half of that table is the honest state of quality assurance at Wumi.
