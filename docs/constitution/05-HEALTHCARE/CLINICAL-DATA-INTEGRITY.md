# Clinical Data Integrity

Doc ID: WUMI-HC-005 · v1.0 · Every claim names its mechanism.

## 1. The seven integrity guarantees

| # | Guarantee | Mechanism | Test |
|---|---|---|---|
| 1 | A signed fact is never rewritten | `encounter_addenda`; corrections append | `encounter_lifecycle` |
| 2 | Every clinical change is attributable | `authz.audit_log` trigger on 29 tables | `audit_trigger_gate` |
| 3 | A result is provisional until signed | status field read on every path | `result_entry` |
| 4 | A patient association is re-checked at write | `has_patient_access` inside the RPC | `consent_rls` |
| 5 | Units are explicit and matched | unit comparison in dispense/result | `dispense` |
| 6 | Money totals cannot drift from lines | `authz.recompute_invoice_totals` | `billing_core` |
| 7 | Ledger rows are unwritable after insert | no UPDATE/DELETE path | `rails_ledger` |

## 2. Timestamps

- `created_at`/`updated_at` are set by the database, not the client.
- A clinical act records when it happened. Offline writes carry device time and
  received time; both are stored, and the UI shows the device time with a
  "synced" marker.
- **DI-01** A timestamp is never silently replaced by sync time (scenario 10 in
  `CLINICAL-TESTING.md` — currently untested).

## 3. Provenance

`provenance` records who or what created a clinical row: human, import, or AI.
- **DI-02** An imported result carries the source system and request id.
- **DI-03** An AI draft carries model, prompt version, and the approving actor
  once signed.
- **DI-04** The workstation does not yet write provenance (G-25). Until it does,
  a workstation-authored row is attributable only through the audit log.

## 4. Known integrity weaknesses

| ID | Weakness | Impact |
|---|---|---|
| E-07 | Ciphertext not bound to its row | an actor with write access can swap two patients' notes |
| G-65 | No version/optimistic-lock column on `encounters` | two devices can overwrite each other silently (same root as G-27) |
| G-66 | `observations.value_*` numeric fields are plaintext | a dump exposes results |
| G-67 | No referential check that a result's analyte belongs to the order's panel | a mismatched result could be attached |
| G-25 | No provenance write from the workstation | weaker attribution |

## 5. Rules

- **DI-05** A correction is a new row with a reason. Deletion of a clinical fact
  is not a supported operation.
- **DI-06** A derived value (BMI, eGFR, interpretation) is stored with the
  formula/version that produced it, or not stored at all.
- **DI-07** A record merge, when built, is one transaction with a tombstone and
  an audit row naming both ids (ID-07).
- **DI-08** An export is a read and is audited as a read.
