# System Test Matrix

Doc ID: WUMI-TEST-001 · v1.0 · Measured 2026-11-07:
`Files=55, Tests=1254` (pgTAP, PASS, 2026-11-11) · `flutter test` 999 pass / 1 skipped ·
Playwright 6 tests. Note: 53 test files exist on disk, 52 are executed by
`supabase test db`.

## 1. Layers and what each is for

| Layer | Tool | Count | Proves |
|---|---|---|---|
| Schema/rule | pgTAP (`supabase/tests/*_test.sql`) | 55 files / 1254 assertions | authority, RLS, money invariants, state machines |
| Domain/UI unit | `flutter test` | 999 | widget logic, providers, formatting, offline paths |
| Surface e2e | Playwright (`apps/hospital-web/tests/smoke.spec.ts`) | 6 | a real browser completes the workflow against a production build |
| Contract | none yet | 0 | RPC argument/response stability |

## 2. Rule coverage — the important half

| Rule area | Test file | Assertion of interest |
|---|---|---|
| Audit coverage of every table | `audit_trigger_gate_test.sql` | a new uncovered table fails the suite |
| Audit shape | `audit_test.sql` | action vocabulary, actor, entity |
| MFA | `mfa_test.sql` | `aal2` required for staff actions |
| Auth RLS | `auth_rls_test.sql`, `consent_rls_test.sql`, `lab_inbox_rls_test.sql`, `pharmacy_inbox_rls_test.sql`, `vault_boundary_test.sql` | cross-actor reads return 0 rows silently |
| Consent | `consent_posture_test.sql`, `report_access_test.sql`, `access_history_test.sql` | revocation takes effect on next read |
| Break-glass / step-up | `vault_stepup_test.sql`, `vault_pin_test.sql` | reason ≥ 10 chars, password re-entry |
| Encounter lifecycle | `encounter_lifecycle_test.sql`, `api_list_patient_encounters_test.sql` | draft → sign, addendum not rewrite |
| Medication safety | `medication_safety_test.sql`, `dispense_test.sql`, `dispense_write_boundary_test.sql` | allergy/interaction refusal + override record |
| Lab | `lab_claim_test.sql`, `lab_result_draft_read_test.sql`, `result_entry_test.sql`, `result_interpretation_onesided_test.sql` | claim, result, sign, provisional vs final |
| Money | `billing_core_test.sql` | issued invoice refuses lines; payment ≤ outstanding; paid invoice cannot be voided; patients cannot list the ledger |
| Rails | `rails_ledger_test.sql` | 2.5% accrual on collected only; ledger rows unrewritable |
| Booking | `appointment_booking_test.sql`, `appointment_write_boundary_test.sql`, `race_test.sql` | double-book prevented in the transaction |
| FHIR shape | `fhir_schema_test.sql` | 12 resource tables, `fhir_extensions`, RLS, cross-facility longitudinal read |
| Terminology | `terminology_seed_test.sql`, `rx02_reference_layer_test.sql` | coded values FK-validated; bad code rejected |

## 3. Browser coverage — the weak half

| Test | Route | Status |
|---|---|---|
| queue renders the day board | `/queue` | pass |
| schedule offers bookable slots | `/reception` | pass |
| schedule resolves a patient by CNIC | `/reception` | pass |
| patient workspace shows the encounter form | `/patients/[id]` | pass |
| reception looks a patient up by CNIC | `/reception` | pass |
| unknown identifier reports no record | `/reception` | pass |

Uncovered routes: `/`, `/login` (implicitly), `/billing`, `/billing/[id]`,
`/rails`, `/lab`, `/pharmacy`. That is G-02.

## 4. The healthcare test set we owe

From the institutional brief, the following are not yet written. Each becomes a
pgTAP file or a Playwright test, never a manual checklist:

1. duplicate patient registration (same CNIC twice → second refused or flagged)
2. wrong-patient association attempt (patient B's id on patient A's session)
3. conflicting clinical record (two addenda, ordering preserved)
4. medication error (dose unit mismatch → refused)
5. allergy mismatch (allergy present, order placed → refused without override)
6. wrong diagnosis association (code from another patient's chart)
7. appointment race (two receptions book the same slot in parallel)
8. missing lab result (order claimed, no result, report cannot be signed)
9. incomplete encounter (sign without required fields → refused)
10. timestamp integrity (device time vs received time both stored)
11. unit conversion (unknown unit → rejected, not imported)
12. terminology mapping (bad code → FK violation)
13. FHIR validation (validator run in CI)
14. AI hallucination (draft containing an unstated medication → evaluation fails)
15. unauthorized access (unaffiliated staff reads a chart → 0 rows)
16. incorrect merge (differing CNIC blocks merge)
17. offline sync conflict (two devices edit one encounter → explicit resolution)

Items 1–6 and 15 have partial coverage inside existing files; the rest are absent.

## 5. Definition of a sufficient test

A test is sufficient when deleting the rule it covers makes it fail. A test that
passes with the rule removed is documentation, not a test — and it is worse than
no test, because it implies protection that is not there.
