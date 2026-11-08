# Clinical Testing

Doc ID: WUMI-QA-006 · v1.0 · The healthcare-specific suite. Status per item is
measured, not aspirational.

## 1. Synthetic data rules

- **CT-01** No real patient data in a test fixture, ever.
- **CT-02** Fixtures use fixed UUIDs with readable prefixes so a failure names
  the actor (existing convention in `supabase/tests/`).
- **CT-03** A fixture that must look real (a name, a note) uses an obviously
  fictional value, never a plausible real person.
- **CT-04** A clinical test asserts the refusal as precisely as the success.

## 2. The seventeen scenarios

| # | Scenario | Where it lives | Status |
|---|---|---|---|
| 1 | Duplicate registration (same CNIC twice) | `registration_redesign` | partial |
| 2 | Wrong-patient association attempt | `consent_rls` | partial |
| 3 | Conflicting clinical records (two addenda, order kept) | `encounter_lifecycle` | partial |
| 4 | Medication dose-unit mismatch | `dispense` | ✅ |
| 5 | Allergy present, order placed | `medication_safety` | ✅ |
| 6 | Diagnosis from another patient's chart | `encounter_lifecycle` | partial |
| 7 | Appointment race (two desks, one slot) | `race`, `appointment_booking` | ✅ |
| 8 | Claimed order with no result cannot be signed | `result_entry` | partial |
| 9 | Incomplete encounter cannot be signed | `encounter_lifecycle` | partial |
| 10 | Device time vs received time both stored | — | ❌ |
| 11 | Unknown unit rejects the result | `result_entry` | partial |
| 12 | Bad terminology code rejected (FK) | `fhir_schema` (M4) | ✅ |
| 13 | FHIR validation in CI | — | ❌ |
| 14 | AI draft containing an unstated medication fails evaluation | — | ❌ (no AI) |
| 15 | Unaffiliated staff reads a chart | `consent_rls`, `auth_rls` | ✅ |
| 16 | Merge with differing CNIC blocked | — | ❌ (no merge) |
| 17 | Offline conflict resolution | — | ❌ (no conflict detection) |

Nine are at least partially covered; four cannot pass because the feature does
not exist. Those four are the acceptance tests for their features, written
before the feature is built — the correct order.

## 3. Clinical safety cases (must never regress)

| Case | Assertion | File |
|---|---|---|
| Allergy blocks a prescription | refusal + override requires reason | `medication_safety` |
| Interaction blocks a dispense | refusal + per-interaction ack | `dispense` |
| Patient cannot rewrite a clinician fact | 0 rows / refusal | `fhir_schema` REC-03 |
| Provisional result never reads as final | status field in every read | `result_entry` |
| Break-glass is visible to the patient | access history row | `access_history` |
| Step-up required to dispense | refusal without password | `dispense_write_boundary` |

## 4. Real-world validation (absent)

No clinician has run a scripted task list against the workstation. Until one
does, "usable by a receptionist" is a design intention, not a finding.

Proposed protocol: 5 tasks × 3 roles, measured on completion without help,
time-on-task, and error count. Target: 5/5 completion for reception and
pharmacy tasks, 4/5 for clinical documentation. Any task needing verbal help is
a design defect (DESIGN §8).

## 5. What would make this suite "done"

Every row above has a status of ✅, and the clinician validation in §4 has been
run once with a written result.
