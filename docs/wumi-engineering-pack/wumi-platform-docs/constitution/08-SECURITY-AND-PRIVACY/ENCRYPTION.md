# Encryption

Doc ID: WUMI-SEC-004 · v1.0 · Verified against the live local database
2026-11-07 (`vault.secrets`, `pg_proc`, `information_schema.columns`).

## 1. Key hierarchy as implemented

```
vault.secrets (3 entries, encrypted at rest by Supabase Vault)
├── phi_dek_v1              → pgp_sym_encrypt / pgp_sym_decrypt for all *_cipher columns
├── cnic_hmac_pepper_v1     → authz.cnic_blind_index(cnic) for equality search
└── claim_code_hmac_pepper_v1 → authz.claim_code_hash(code)
        │
        ▼
authz.decrypt_phi(p_cipher, p_key_name default 'phi_dek_v1')
authz.encrypt_phi(p_plain,  p_key_name default 'phi_dek_v1')
        │
        ▼
18 `*_cipher bytea` columns in `public`
```

There is **one** data key for all PHI. That is a deliberate simplification and it
is the largest cryptographic gap in the system (E-06).

## 2. What is encrypted (18 columns, exact)

`allergy_intolerances.note_cipher` · `conditions.note_cipher` ·
`diagnostic_reports.conclusion_cipher`, `specimen_note_cipher` ·
`encounter_addenda.note_cipher` · `encounter_diagnoses.note_cipher` ·
`encounters.assessment_cipher`, `note_cipher`, `reason_narrative_cipher` ·
`medication_dispenses.interaction_override_reason_cipher` ·
`medication_requests.decline_reason_cipher`,
`dosage_instruction_narrative_cipher`, `note_cipher`,
`prescribe_interaction_override_cipher` · `observations.note_cipher` ·
`patient_identifiers.value_cipher` · `service_requests.note_cipher`,
`reason_narrative_cipher`

## 3. What is NOT encrypted, and why it matters

| Plaintext | Consequence if the DB leaks |
|---|---|
| `patients.given_name`, `family_name`, `birth_date`, `gender` | the person is identifiable |
| `patients.app_id`, `card_token` | a token that can be presented at a desk |
| `appointments.start_time`, `practitioner_id` | who saw which doctor, when |
| `invoices`/`payments` amounts | financial profile |
| `observations.value_*` numeric fields | lab results in the clear |
| `authz.audit_log.old_data/new_data` | ciphertext for cipher columns, but plaintext for the rest |

Stating this plainly prevents the false claim "PHI is encrypted". The accurate
claim is: **clinical narrative and national identifiers are encrypted; the
demographic and scheduling envelope is not.**

## 4. Properties of the current scheme

- **E-01** `pgp_sym_encrypt` uses a random session key and salt per call, so the
  same plaintext encrypts differently every time. Equality search on a cipher
  column is therefore impossible by design.
- **E-02** Searchable identity uses a **blind index**: `authz.cnic_blind_index`
  is an HMAC with a vault pepper, stored in `patient_identifiers.value_bidx`.
  Deterministic, so it supports equality, and it does not reveal the CNIC.
- **E-03** Decryption happens only inside a `SECURITY DEFINER` function that has
  already checked authority. No client ever receives a cipher column (DB-16).
- **E-04** Keys live in Vault, never in source, never in a migration. A missing
  key raises `phi_key_not_found` rather than returning plaintext or NULL.
- **E-05** Audit rows store ciphertext for cipher columns, which is correct: the
  audit trail must not become a plaintext copy of the chart.

## 5. Weaknesses, precisely

| ID | Weakness | Impact | Fix |
|---|---|---|---|
| E-06 | One DEK for every facility and every column | one key compromise = all tenants | per-facility envelope: DEK wrapped by a KMS key |
| E-07 | **Fixed for `patient_identifiers`** (2026-11-11); the other 17 `*_cipher` columns are still unbound | a table writer could swap two patients' encrypted notes and the app decrypts the wrong note under the right row | done: `wumi1.<context-tag>.` envelope + a write-boundary trigger that refuses a foreign tag, and `decrypt_phi` strips the tag so all 58 readers are unchanged (7 pgTAP). Remaining: G-79 |
| E-08 | No rotation procedure or key versioning | a suspected key leak has no safe remedy | `phi_dek_v2` + read-old/write-new migration |
| E-09 | No KMS/HSM; Vault passphrase is a local secret | a host compromise yields the key | managed KMS, or Vault with an external seal |
| E-10 | Numeric observations and demographics are plaintext | "encrypted at rest" is partial | column encryption or an encrypted-at-rest volume, decided by ADR |
| E-11 | Local dev runs Postgres without TLS on localhost | low (loopback) but trains the wrong habit | keep hosted TLS enforced; document the boundary |
| E-12 | No automated check that a new clinical column is `*_cipher` | drift | extend the audit-coverage gate to fail on a plaintext clinical column |

E-07 is subtle and important: without AAD, encryption protects against a dump
but not against a tampering insider. The identifier table is now bound: a
ciphertext whose tag names another patient or another identifier type is refused
at the write boundary, whichever code path writes it. The tag is checked where a
move can actually happen, and measured (`authz.phi_binding_report()`) so the
remaining unbound columns are a number, not an assumption.

## 6. Rules

- **E-13** A new clinical narrative column MUST be `*_cipher` and MUST be read
  through a function that checks authority (S-02).
- **E-14** A new searchable identifier MUST use an HMAC blind index with a vault
  pepper — never a deterministic encryption of the raw value.
- **E-15** A new cipher column MUST NOT be added to an RPC's return set.
- **E-16** Key material MUST NOT appear in migrations, seeds (except the
  explicitly marked dev factors), logs, error messages, or fixtures.
- **E-17** Rotating a key is a documented migration, not a manual UPDATE.

## 7. Acceptance for "encryption is done" (not yet met)

1. Per-facility or per-tenant key separation (E-06).
2. Ciphertext bound to its row (E-07), proven by a pgTAP test that swaps two
   ciphertexts and expects a failure.
3. A rotation performed once end-to-end on dev data (E-08).
4. The plaintext-column gate green (E-12).
5. A written statement of what is *not* encrypted, published internally and
   reflected in any customer-facing claim.
