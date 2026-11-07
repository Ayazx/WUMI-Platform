# Privacy

Doc ID: WUMI-SEC-006 · v1.0 · Engineering rules in force; legal determinations
explicitly marked `[PENDING LEGAL]` and never assumed.

## 1. What Wumi's privacy model actually is

Three mechanisms exist and are implemented:

1. **Consent as a gate, not a checkbox.** `consents` (scoped: whole record,
   encounters, labs, prescriptions) plus `record_shares` and
   `vault_grants`. Evaluated on every read through `authz.has_patient_access`,
   `has_category_consent`, `has_open_posture_access`, `has_live_vault_grant`.
2. **Patient-held vault.** `vault_items`, `vault_grants`, `vault_pin`,
   `vault_pin` + step-up. The patient can hold a record item closed even from a
   treating clinician.
3. **Notice acceptance.** `pdpb_consents` records `privacy_notice_version`,
   `consented_at`, `ip_address` per user. Versioned, so a notice change is a new
   row rather than an edit.

Plus break-glass (`break_glass_grants`, reason ≥ 10 chars, ≤ 3/hour, audited,
visible to the patient).

## 2. Privacy rules

- **P-06** Collect the minimum needed for care or billing. A field with neither
  purpose is not collected.
- **P-07** Consent is scoped and revocable; revocation takes effect on the next
  read (implemented — the check is inside the read path, not cached at login).
- **P-08** A patient can see who accessed their record and why
  (`api_get_my_access_history`). Access without a reason (break-glass) is a
  defect.
- **P-09** Every export carries the notice version in force at export time.
- **P-10** De-identification does not exist. Until it does, no clinical data
  leaves the tenant for research, analytics, or model training. This is a hard
  rule, not a preference.
- **P-11** A third-party processor (AI provider, messaging provider, lab) gets
  the minimum data needed for its function, never a chart dump. Contractual
  controls are a prerequisite, not a follow-up.
- **P-12** Deletion is a request-and-review process, not a cascading delete. A
  clinical record has legal retention obligations that engineering must not
  unilaterally shorten.

## 3. What is legally unresolved — stated, not guessed

| Question | Status | Why it blocks |
|---|---|---|
| Is the Pakistan Personal Data Protection Bill in force, and in which form? | `[PENDING LEGAL]` | determines lawful basis, breach-notification window, and cross-border rules. The product models PDPB-style consent; that is a design choice, not a compliance claim. |
| Does a Wumi deployment become a HIPAA covered entity or business associate? | `[PENDING LEGAL]` | only relevant for US customers; requires a BAA either way. No HIPAA claim may appear in any material until determined. |
| Cross-border transfer of PHI (AI providers, cloud region) | `[PENDING LEGAL]` | determines whether an offshore model provider may see PHI at all |
| Retention period per data class (clinical, billing, audit, logs) | `[PENDING LEGAL + FOUNDER]` | blocks G-05 |
| Patient right to erasure vs clinical retention | `[PENDING LEGAL]` | determines whether P-12 is even the right shape |
| Breach notification recipient and deadline | `[PENDING LEGAL]` | blocks the incident runbook's final step |

No document, deck, or website may state a compliance certification. The accurate
position is: *controls are built; certification and legal determination are not
done.*

## 4. Data classification

| Class | Examples | Handling |
|---|---|---|
| C4 Clinical narrative | encounter notes, assessment, result conclusions | `*_cipher`, authority-checked decrypt, audited reads |
| C3 Identifiers | CNIC, phone, claim codes | `value_cipher` + HMAC blind index |
| C2 Demographics & schedule | name, DOB, appointment times | plaintext in DB, RLS-scoped, masked in shared UI |
| C2 Financial | invoice totals, payments | plaintext, RPC-only writes, audited |
| C1 Operational | facility names, practitioner names, catalog | plaintext, org-readable |
| C0 Public | marketing content | none |

The classification drives the encryption requirement: a C4 column that is not
`*_cipher` is a defect (E-13).

## 5. Access transparency

- Patients see access history; staff do not see who else viewed a chart (that is
  an `audit.view` capability, not a default).
- Break-glass is visible to the patient by design — the deterrent is disclosure,
  not secrecy.
- Every read that decrypts C4 data writes an audit row (S-03). That is why
  audited read RPCs are `VOLATILE` (DB-14).

## 6. Gaps

| ID | Gap | Impact |
|---|---|---|
| G-42 | No retention policy per class | data kept forever by default |
| G-43 | No export (portability) path | patient cannot take their record |
| G-44 | No deletion/anonymisation workflow | requests are handled manually |
| G-45 | No privacy-notice version history surfaced in the app | a patient cannot see which notice they accepted |
| G-46 | No processor register (who receives what) | P-11 cannot be verified |
| G-47 | No de-identification, therefore no research use | research engine is blocked on this, not on models |

## 7. Acceptance for "privacy is done" (not yet met)

1. Legal determinations in §3 resolved and recorded.
2. Retention per class implemented and enforced by a job.
3. Export and deletion workflows exist and are audited.
4. A processor register exists and is reviewed per release.
5. The notice version a patient accepted is visible to them.
