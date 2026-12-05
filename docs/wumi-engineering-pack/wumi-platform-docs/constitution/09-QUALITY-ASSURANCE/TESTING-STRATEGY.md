# Testing Strategy

Doc ID: WUMI-QA-003 · v1.0 · Measured 2026-11-08.

## 1. What each layer proves

| Layer | Tool | Today | Proves | Cannot prove |
|---|---|---|---|---|
| Schema/rule | pgTAP | 52 files / 1218 | authority, RLS, state machines, money | that a screen uses the rule |
| Domain/unit | `flutter test` | 999 | widget logic, providers, formatting | server truth |
| Surface e2e | Playwright | 7 | a browser completes a workflow | that the data is right |
| Contract | none | 0 | two consumers agree on an RPC shape | — |
| Load | none | 0 | behaviour under concurrency | — |
| Accessibility | none | 0 | WCAG 2.2 AA | clinical meaning |
| Recovery | none | 0 | restore, replay, conflict | — |

Four of seven layers do not exist. That is the honest state.

## 2. The rule that decides whether a test is real

> Deleting the rule must make the test fail.

A test that passes with the rule removed is documentation pretending to be
protection — worse than no test, because it implies coverage. Every refusal needs
a test too, not only the happy path (R-12).

## 3. Layer ownership

- **pgTAP** owns every rule that can refuse. If it lives in an RPC, its test is
  here.
- **Flutter tests** own presentation, state, formatting, offline queue. They do
  not re-test server rules.
- **Playwright** owns "a real browser completes this on a production build". Not
  a place for business rules.
- **Contract tests** (absent) will own RPC argument/response shape. Today a
  rename is caught only when one consumer breaks at runtime.

## 4. Traceability

Every MUST in the constitution has either a test that fails without it, or a
row in `ACCEPTANCE-THRESHOLDS.md` explaining why it is unmeasured. A MUST with
neither is a gap, not a rule.

## 5. What is missing, in priority order

1. Contract test per RPC used by two surfaces (workstation + mobile).
2. Load test for the queue board and reception lookup.
3. axe pass per route (`@axe-core/playwright`).
4. Restore rehearsal script.
5. Cross-tenant negative for every PHI/money RPC (G-02).
6. The 17 healthcare scenarios in `CLINICAL-TESTING.md`.
