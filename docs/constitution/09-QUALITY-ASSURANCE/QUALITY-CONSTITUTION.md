# Quality Constitution and Acceptance Thresholds

Doc ID: WUMI-QA-001 · v1.1 · Owner: QA function · Status: in force for new work.

**Document set.**

| File | Covers |
|---|---|
| `ACCEPTANCE-THRESHOLDS.md` | the registry: metric, method, baseline, target, reject-below, owner; plus the 10 explicit rejection criteria |
| `TESTING-STRATEGY.md` | what each layer proves, layer ownership, the four missing layers |
| `SECURITY-TESTING.md` | automated controls, abuse cases, the two that cannot pass yet (G-32, E-07) |
| `PERFORMANCE-TESTING.md` | what was measured, what must be measured, device classes, rejection rules |
| `CLINICAL-TESTING.md` | the 17 healthcare scenarios, synthetic-data rules, clinician validation protocol |
| `03-ENGINEERING/RELIABILITY-STANDARDS.md` | failure modes per workflow, retry, idempotency, RTO/RPO, degradation |

## The gate

A change ships only if all five hold:

1. **Rule-level**: the rule it implements has a test that fails without it.
2. **Data-level**: schema replay (`supabase db reset` → `supabase test db`) green.
3. **Surface-level**: the screen was exercised against the local stack.
4. **Failure-level**: the refusal path was seen once, with its message.
5. **Evidence-level**: the PR states what was run and what it printed.

"Compiles and looks right" is not a gate. It has produced every defect found this
cycle.

## Thresholds

Measured today (2026-11-07) unless marked *proposed*.

| Metric | Current | Minimum to merge | Target | Reject below |
|---|---|---|---|---|
| pgTAP assertions | 1218 | no decrease | +1 per new rule | any failure |
| Dart tests | 999 | no decrease | +1 per new rule | any failure |
| Workstation e2e | 7 | no decrease | 1 per top-level route | any failure |
| Migration replay | green | green | green | any failure |
| `npm run build` | clean | clean | clean | any type error |
| Audit coverage gate | green | green | green | any uncovered table |
| RLS on PHI tables | 60/60 | 100% | 100% | any table without RLS |

*Proposed, pending founder approval* — these are budgets, not measurements:

| Surface | Budget | Rationale |
|---|---|---|
| Reception lookup (CNIC → record) | p95 < 800 ms on clinic LAN | one desk action, human-paced |
| Queue board render | p95 < 1.5 s | merged per-provider read |
| Encounter save | p95 < 600 ms | clinician waits mid-consult |
| Invoice issue | p95 < 500 ms | single-row transaction |
| Payment record | p95 < 800 ms | includes rails accrual |
| Workstation first load (cold) | < 2.5 s on 4G | desk, wired in practice |
| Mobile cold start | < 3 s on a mid-range Android | current device class |

## Clinical-safety thresholds (non-negotiable)

- A wrong-patient association is a **release blocker**, not a bug.
- An unlogged change to a clinical or financial fact is a **release blocker**.
- An AI suggestion rendered as a confirmed fact is a **release blocker**.
- A medication or allergy check that can be bypassed without a recorded reason is
  a **release blocker**.

## What a defect report must contain

Route or RPC, the exact input, the observed output, the expected output, and
whether an audit row was written. Without those five, it is a rumour.
