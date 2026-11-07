# Patient Identity

Doc ID: WUMI-HC-002 · v1.0 · Status: partially implemented. Every claim below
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

## 5. NADRA Nishan (absent — G-07)

No integration exists and none is claimed. Before any code:

- confirm the official product, contract, and sandbox access,
- confirm the auth scheme, signing, and payload shape from official documentation
  only,
- confirm consent wording and data-minimisation requirements,
- define the adapter boundary (S-08, API integration rules),
- define failure and manual-fallback behaviour: an unavailable NADRA must not
  block registration; it degrades to `unverified`.

Nothing about NADRA endpoints, scopes, or pricing may be written into this
constitution from memory. Those are `[PENDING: official documentation]`.

## 6. Consent as part of identity

Identity without consent is surveillance. A record is opened only with a live
consent scope (`consents`, `pdpb_consents`), a break-glass reason, or the
patient's own session. Revocation takes effect on the next read, not the next
login (P-02). Every access writes an audit row the patient can see (P-03).
