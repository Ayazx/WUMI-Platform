# Database Inventory

Doc ID: WUMI-CS-002 · v1.0 · measured 2026-11-07.

## Schemas

| Schema | Purpose |
|---|---|
| `public` | Domain tables and the `api_*` RPC surface clients call |
| `authz` | Authority helpers, permission catalog, overrides, audit log |
| `vault` | Key material for PHI encryption (dev: local keys) |
| `auth` / `storage` | Supabase-managed (GoTrue, Storage) |

## Domain tables by area (60 total, exact names)

- Identity & people: `patients`, `patient_identifiers`, `patient_relationships`,
  `practitioners`, `profiles`, `facility_memberships`, `facilities`.
- Consent, privacy & vault: `consents`, `pdpb_consents`, `record_shares`,
  `vault_items`, `vault_grants`, `vault_pin`, `break_glass_grants`,
  `patient_claim_codes`, `probe_rate_limit`.
- Clinical: `encounters`, `encounter_addenda`, `encounter_diagnoses`,
  `conditions`, `observations`, `allergy_intolerances`, `service_requests`,
  `medication_requests`, `medication_dispenses`, `diagnostic_reports`,
  `episode_of_care`, `attachments`, `provenance`, `upload_reservations`.
- Routing & inboxes: `service_request_targets`, `medication_request_targets`,
  `pharmacy_inbox_feed`, `provider_notification_ledger`, `notifications`.
- Scheduling: `appointments`, `practitioner_availability`,
  `practitioner_availability_overrides`, `availability_delegates`,
  `appointment_reminders`, `reminder_preferences`.
- Money (new this cycle): `service_catalog`, `invoices`, `invoice_lines`,
  `payments`, `rail_rates`, `rails_entries`.
- Reference: `codes`, `code_systems`, `reference_ranges`, `panel_components`,
  `analyte_reference_catalog`, `analyte_value_sets`, `drug_interactions`,
  `allergen_cross_map`, `formulary_ingredients`, `rxnorm_atc_class`,
  `specialties`, `practitioner_specialties`.
- Platform: `outbox_entries`.

## Rules encoded in the schema

- 102 RLS policies; every PHI table is covered by the audit-coverage gate test.
- PHI columns are ciphertext (`note_cipher`, `assessment_cipher`,
  `value_cipher`, …) and decrypt only inside `authz.decrypt_phi`.
- Money tables have SELECT policies only — no INSERT/UPDATE/DELETE policy, so a
  client cannot write them even if it bypasses the UI.
- `authz.audit_log` accepts `INSERT`/`UPDATE`/`DELETE`/`READ` actions only
  (`audit_log_action_check`); a wrong verb fails the whole transaction.

## Known gaps

No tables yet for: claims/insurance, procurement, inventory, receipts, payouts,
research consent/de-identification, WhatsApp conversations, AI runs/prompts.
Each needs an ADR before a migration.
