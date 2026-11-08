# Security Testing

Doc ID: WUMI-QA-004 · v1.0 · Measured 2026-11-08.

## 1. What is automated today

| Control | Test | Assertion |
|---|---|---|
| Cross-actor denial | `consent_rls`, `vault_boundary`, `auth_rls` | 0 rows / raises |
| Cross-facility denial | `lab_inbox_rls`, `pharmacy_inbox_rls` | 0 rows |
| Patient cannot list org ledger | `billing_core` | refusal |
| Step-up required to dispense | `dispense_write_boundary` | refusal without password |
| Interaction override needs a reason | `medication_safety` | refusal with empty reason |
| Audit action vocabulary | `audit` | `CREATE` rejected |
| Audit coverage of every table | `audit_trigger_gate` | uncovered table fails |
| Break-glass reason length | `vault_stepup` | `< 10` chars refused |
| MFA required | `mfa` | `aal1` refused |

## 2. What is manual or absent

| Area | State |
|---|---|
| Secret scanning | **absent** (G-09) — the cheapest open risk |
| Dependency audit | **absent** — `npm audit`, `flutter pub outdated` |
| Rate limiting verification | **absent** (G-30) |
| PHI-in-logs check | **absent** (G-31) |
| Prompt-injection testing | not applicable yet (no AI) |
| Penetration test | never performed |
| SAST | only the compiler and `eslint` |
| Mobile app hardening (root/jailbreak, screenshots, clipboard) | never assessed |

## 3. Abuse cases that must be tested before a paying facility

1. Actor at facility A calls every list RPC with facility B's id → refused.
2. Actor calls a list RPC with `p_organization_id = NULL` → `invalid_argument`.
3. Patient session reads another patient's encounter, order, result, invoice.
4. Suspended user with a live JWT calls a write RPC → refused (`is_active`).
5. Denied permission override beats a role grant → refused.
6. Break-glass 4th call in an hour → `rate_limited`.
7. Dispense without step-up, then with a wrong password, then correct.
8. Replayed payment request → one row (needs G-32 first).
9. Swapped ciphertext between two patients → must fail (needs E-07 first).
10. Upload a file with an executable content type → rejected.

Items 8 and 9 cannot pass today; they are the acceptance tests for G-32 and
E-07.

## 4. Rules

- **ST-01** Every new security control ships with a denial test.
- **ST-02** A security test asserts the *absence* of data or the exact refusal
  code, never a log message.
- **ST-03** Tests use synthetic data only; no real patient data in fixtures.
- **ST-04** A security finding gets a severity, an owner, and a test that fails
  until it is fixed.

## 5. Cadence

Per PR: the automated set above. Per release: dependency audit + secret scan.
Quarterly: abuse-case review against the threat model. Annually: external
penetration test, once a customer requires it.
