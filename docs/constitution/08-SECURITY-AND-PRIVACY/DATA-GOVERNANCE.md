# Data Governance

Doc ID: WUMI-SEC-007 · v1.0 · Status: rules in force; retention and residency
are `[PENDING]` and named as such.

## 1. Ownership

| Data | Business owner | Technical owner | System of record |
|---|---|---|---|
| Patient identity | Founder (clinical governance) | Eng | `patients`, `patient_identifiers` |
| Clinical record | Treating clinician; patient holds consent | Eng | `encounters` + children |
| Consent & vault | Patient | Eng | `consents`, `vault_*` |
| Money | Founder | Eng | `invoices`, `payments`, `rails_entries` |
| Audit | Founder | Eng | `authz.audit_log` (append-only) |
| Reference data | Clinical governance | Eng | `codes`, `drug_interactions`, `service_catalog` |
| Operational logs | Eng | Eng | none yet (OBS §1) |

A table without a named business owner is a table nobody is accountable for.

## 2. Lifecycle rules

- **DG-01** Every table is assigned a class (C0–C4, `PRIVACY.md` §4) in its
  migration comment.
- **DG-02** Deletion is soft for clinical and financial rows and hard for
  operational rows, and the choice is explicit per table.
- **DG-03** An archival move must preserve the audit trail's ability to resolve
  the row. An archive that breaks `audit_log.row_pk` lookup is a data-loss event.
- **DG-04** Reference data is versioned by migration; a clinical code is never
  edited in place on a live database.
- **DG-05** A backup is not a governance exception: restoring a backup restores
  the retention obligations with it.
- **DG-06** Cross-border storage or processing requires a written decision
  (`PRIVACY.md` §3), not a default region chosen by a deployment tool.
- **DG-07** A dataset used for model evaluation is derived, minimised, and
  access-controlled like C3 at minimum.

## 3. Retention — the honest state

Nothing is retained by policy today; everything is retained by default. That is
safe for a pilot and unacceptable for production.

| Class | Proposed retention (draft, not approved) | Blocking question |
|---|---|---|
| C4 clinical | 10 years after last encounter | local medical-records law |
| C3 identifiers | life of the record | — |
| C2 financial | 7 years | tax law |
| C1 operational | 2 years | — |
| Audit | 7 years, immutable | legal hold requirements |
| Logs | 30 days | — |

These numbers are **drafts pending legal input**. They are written here so the
absence of a policy is visible rather than implied.

## 4. Residency

- Local development: Docker on the developer machine, no real patient data.
- Hosted: Supabase region chosen per deployment; none chosen yet for production.
- Model providers: no PHI leaves the tenant until a provider passes a written
  PHI policy (AI-07). None has.

## 5. Data quality obligations

Clinical data integrity is a governance concern, not only an engineering one:

- A duplicate patient is a governance defect with a named reviewer (ID-07).
- A wrong-unit result is a governance defect (`LAB-03`).
- A merged record must be reversible while its tombstone exists.

## 6. Gaps

| ID | Gap |
|---|---|
| G-42 | No retention policy (see §3) |
| G-48 | No archive tier or partition strategy for old encounters |
| G-49 | No data-lineage record for derived data (exports, evaluation sets) |
| G-50 | No legal-hold mechanism to suspend deletion |
| G-46 | No processor register |
| G-51 | No owner assigned for operational logs (they do not exist yet) |

## 7. Acceptance for "data governance is done" (not yet met)

1. Retention per class approved and enforced by a scheduled job, with a dry-run
   report before the first deletion.
2. A legal hold can suspend deletion for one patient or one facility.
3. Archival preserves `audit_log.row_pk` resolution, proven by a test that
   resolves an archived row from its audit entry.
4. A processor register exists and is reviewed per release.
5. Every table's migration comment states its class (DG-01), checkable by a
   schema query.
