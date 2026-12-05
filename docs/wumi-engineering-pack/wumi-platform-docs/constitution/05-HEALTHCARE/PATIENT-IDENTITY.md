# Patient Identity

Doc ID: WUMI-HC-002 · v1.1 · Status: partially implemented. Every claim below
names its evidence or says `absent`.

## 1. What identity means in Wumi

A patient is a person with a stable internal id, one or more identifiers, and a
consent-governed record. A name is a label. A phone number is a label. **Neither
establishes identity.**

## 2. Implemented today (verified)

| Capability | Evidence |
|---|---|
| Internal patient id (`uuid`) | `patients.id` |
| National identifier record | `patient_identifiers` |
| Lookup by 13-digit CNIC | `api_lookup_patient` — digits only, returns `{found, patient_id, …}` |
| Lookup by card token | same RPC via `card_token` |
| Record id prefix (`WMH-…`) | `patients` record id — **not** a card token; confusing them was a real bug |
| Claim code (one-time record claim) | `patient_claim_codes` |
| Vault PIN (patient-held key gate) | `vault_pin`, `vault_items`, `vault_grants` |
| Relationships (guardian, dependent) | `patient_relationships` |
| Break-glass with written reason | `break_glass_grants`, `api_break_glass_access` |
| Access history visible to the patient | `api_get_my_access_history` |
| Identifier verification state | `patient_identifiers.verification_status` + `verified_at` (2026-11-11) |
| Verification event log, idempotent and org-attributed | `identity_verifications` + `api_start/record/list_identity_verification` |
| Provider registry, disabled by default | `identity_providers`, `identity_services` |

## 3. Rules

- **ID-01** CNIC is normalised before storage and before lookup: digits only,
  exactly 13. Formatting (`12345-1234567-1`) is a display concern.
- **ID-02** Lookup is clinician-gated. A receptionist resolves a patient by CNIC
  through the front-desk path, not by opening a clinical chart. Billing opens
  from the queue's **Bill** action, not from a CNIC box — because the lookup RPC
  is clinician-only and widening it would be a security regression.
- **ID-03** A lookup that returns zero rows is `not_found`, not an error page. A
  lookup that returns more than one row is a defect in the uniqueness rule and is
  surfaced, never silently resolved by picking the first.
- **ID-04** Full CNIC is never rendered on a shared workstation screen. Show
  name + last four digits + record prefix (WF-10).
- **ID-05** A patient without a national identifier is a first-class patient: a
  temporary identifier is issued and marked `unverified`. Wumi never fabricates
  a CNIC to fill the field.
- **ID-06** An unverified identity is never displayed as verified. Verification
  status is a field with history, not a boolean flag set once.
- **ID-07** Merging two patient records is **absent**. Until it exists, a
  suspected duplicate is reported and handled manually. A naive merge is worse
  than a duplicate.
- **ID-08** Identity verification is an **event**, never a flag: the current state
  of an identifier is derived from its latest event, and every event is auditable.
- **ID-09** No external provider is on the critical path of registration. With the
  provider disabled or unreachable, registration completes and the identifier stays
  `unverified`. `unavailable` is not `failed`, and neither is `verified`.
- **ID-10** A verification outcome may update the identifier's state and nothing
  else. It never writes a name, date of birth, or any clinical field. A provider
  assertion that disagrees with the record is surfaced for a human, not applied.
- **ID-11** Verification is never queued for offline replay. Each attempt is a
  billed external call bound to a consent event; the offline state is `pending`.
- **ID-12** The patient record's identifier is the internal uuid. No sequential
  national-provider-shaped key is minted — a second identifier is a second thing to
  reconcile and an enumerable one.
- **ID-13** Verification is attributed to the requesting facility and its cost is
  recorded, so identity work is never invisible spending.

## 4. Duplicate detection (absent — G-06)

Not implemented. The design constraint for when it is:

1. Candidates are proposed by exact identifier match, then by
   surname + given name + date of birth + phone, in that order of confidence.
2. A candidate list is reviewed by a human. Nothing merges automatically.
3. A merge moves encounters, orders, dispenses, invoices, and consent grants in
   one transaction, leaves a tombstone row on the losing id, and writes an audit
   row naming both ids and the actor.
4. A merge is reversible while the tombstone exists; after the retention window
   it is not, and the UI must say so before the action.
5. False-positive prevention: differing national identifiers block a merge
   outright; a reviewer must resolve the conflict explicitly.

## 5. National providers (substrate built; no provider licensed — G-07)

Wumi's identity model is provider-independent by construction (ADR-0010). A
national provider is one possible **verifier**, never the owner of the patient
record. What exists today is the seam: identifier state, a verification event
log, a provider/service registry, and three RPCs that enforce the rules above.
The provider row `nadra_nishan` ships `disabled`, and calling it returns
`verification_unavailable` — which is the correct behaviour, not a placeholder.

Facts, blocking prerequisites and the failure map live in
`05-HEALTHCARE/NADRA-NISHAN-INTEGRATION.md`; the architectural review of the
integration proposal lives in `07-INTEGRATIONS/NADRA-PROPOSAL-ASSESSMENT.md`.
Nothing about provider endpoints, scopes or pricing enters this document from
memory.

## 6. Consent as part of identity

Identity without consent is surveillance. A record is opened only with a live
consent scope (`consents`, `pdpb_consents`), a break-glass reason, or the
patient's own session. Revocation takes effect on the next read, not the next
login (P-02). Every access writes an audit row the patient can see (P-03).
