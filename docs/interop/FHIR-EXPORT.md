# FHIR export and terminology (P-09)

> **How to see it working** — reset the DB, sign in as `doctor@wumihealth.dev` (`Wumi@DevTest2026`,
> TOTP via `node scripts/dev-totp.mjs doctor@wumihealth.dev`), then call
> `POST /rest/v1/rpc/api_export_fhir_bundle` with `{"p_patient_id":"e0000000-0000-0000-0000-0000000000d1"}`.
> The response is a FHIR R4 Bundle (collection) with 8 resource types. The pgTAP proof is
> `wumi-health/supabase/tests/fhir_export_test.sql` (12 assertions) and
> `wumi-health/supabase/tests/terminology_test.sql` (32 assertions), both from a clean `db reset`.

## Decision: where the mapping lives

**The mapping lives in the database** (`api_export_fhir_bundle`, migration `…0169`), not in a
TypeScript module beside the server surface. Reason: the export is a read of the same rows the
chart reads, under the chart's gate. A TS module would need its own connection, its own gate, and
its own copy of the rule — two places for a clinical disclosure to go wrong. In Postgres the rule,
the gate, the family read and the audit are one function, and a writer that forgets the mapping
cannot bypass it. Cost: the FHIR shape is SQL, so a future FHIR-version change is a migration.
This is the ADR the master prompt §8 asks P-09 for; it belongs in
`docs/constitution/11-RELEASE-AND-GOVERNANCE/ARCHITECTURE-DECISIONS.md` as a new ADR (not written
here — that file is shared).

## What is emitted

`api_export_fhir_bundle(p_patient_id uuid) → jsonb` returns:

```json
{ "resourceType": "Bundle", "id": "<uuid>", "type": "collection",
  "meta": { "lastUpdated": "<instant>", "profile": ["urn:wumi:fhir/r4/patient-export"] },
  "exported_by": "<auth.uid>",
  "entry": [ { "fullUrl": "Patient/<id>", "resource": { "resourceType": "Patient", ... } }, ... ] }
```

| Resource | Source table | Columns projected |
|---|---|---|
| `Patient` | `patients` | `id`, `app_id` → identifier, `given_name`/`family_name` → name, `gender`, `birth_date` → birthDate, `fhir_extensions` → extension |
| `Encounter` | `encounters` | `id`, `status`, `class_code`/`class_display`, `period_start`/`period_end`, `diagnosis_system`/`code`/`display`, decrypted `reason_narrative_cipher`/`note_cipher`, `terminology_version` → `meta.tag` |
| `ServiceRequest` | `service_requests` | `id`, `status`, `intent`, `code_*`, `encounter_id`, `authored_on`, decrypted reason, version tag |
| `DiagnosticReport` | `diagnostic_reports` | `id`, `status`, `code_*`, `service_request_id` → `basedOn`, `effective_time`, `issued_at`, decrypted `conclusion_cipher`, `result[]` → the Observations with that `diagnostic_report_id` |
| `Observation` | `observations` | `id`, `status`, `code_*`, `encounter_id`, `effective_time`, `value_quantity`/`value_unit` → valueQuantity (UCUM system URI), `value_string`/`value_integer`/`value_boolean`, `reference_range_*`, `interpretation`, decrypted note, version tag |
| `MedicationRequest` | `medication_requests` | `id`, `status`, `intent`, `medication_code_*` → medicationCodeableConcept, `encounter_id`, `authored_on`, `prior_prescription_id`, decrypted dosage narrative, version tag |
| `Provenance` | `provenance` | `id`, `target_table`/`target_row_id` → target, `recorded_at`, `activity`, `agent_user_id`/`agent_practitioner_id` → agent |
| `Consent` | `consents` | `id`, `status`, `patient_id`, `category`, `purpose`, `expires_at` → period.end, `fhir_extensions` |

Every resource in `entry` is `{"fullUrl", "resource":{"resourceType","id",...}}`. NULL values are
stripped, not faked. A merged patient exports whole (`patient_ids()` family), so a duplicate's
visits and results do not vanish from the file.

### What is deliberately absent

- **The audit log, internal `*_cipher` columns, and other patients' rows.** Notes are decrypted
  (this is the chart read, serialised); ciphertext keys never appear. Test assertion 9 asserts no
  `_cipher` reaches the file.
- **PDPB signup consent** (`pdpb_consents`) — it is a product notice acknowledgement, not a FHIR
  `Consent` resource. The portability export (`api_export_patient_record`) still carries it.
- **A validator verdict.** Validation is structural: pgTAP parses the bundle as JSON, checks the
  envelope keys and every `entry.resource.resourceType`, then compares 27 seeded resources field
  by field against `fixtures/golden-bundle.json`. **No external validator (HAPI, network call, or
  any dependency) is used or assumed.** A resource that is conformant beyond that structural
  contract has not been verified here.
- **Timestamps and the random app-id** are excluded from the golden diff: `seed.sql` writes them as
  `now() - interval` and `issue_app_id()` is random, so their values are not stable across resets.
  The test asserts they are present (assertion 7). Provenance ids are `gen_random_uuid()`, so
  Provenance is checked by structure/activity, not by a fixed id.

## Permission, refusal codes, audit

- Gate: `authz.has_patient_access(p_patient_id)` — the **same** gate as the chart and the record
  export (`…0154`). No new permission, no wider read. The function is `VOLATILE` because it audits
  its own read (G-87: PostgREST runs STABLE functions read-only).
- Refusals, always `P0001` with a stable snake_case message: `not_authenticated`, `not_authorized`,
  `patient_not_found`. Terminology RPCs add `invalid_terminology_change`, `rationale_required`,
  `unknown_code_system`, `invalid_decision`, `review_not_pending`, `review_already_decided`; the
  append-only trigger raises `terminology_review_immutable`.
- Every export writes one `authz.audit_log` row: `table_name='fhir_bundle'`, `action='EXPORT'`,
  `row_pk=<root patient>`, `actor_uid=<caller>`. A download is a disclosure.

## Terminology (G-60…G-64)

| Gap | What shipped | Where |
|---|---|---|
| G-60 | Every system in `codes` gets a FHIR `CodeSystem` + `ValueSet` as JSONB on `code_systems`, readable through `api_list_terminology_artifacts()`. SNOMED (registered, unseeded) gets no artefact — stated, not fabricated. | `…0170`, test 1-3 |
| G-61 | `terminology_version` on `observations`, `diagnostic_reports`, `service_requests`, `medication_requests`, `encounters`, stamped by `authz.pin_terminology_version()` from `code_systems.version` on every insert/update (a forged value is overwritten). Existing rows backfilled. | `…0170`, test 4-11 |
| G-62 | `codes.aliases text[]` + GIN; `api_search_codes` (the existing seeded-only search path) matches aliases within a system; `api_search_codes_by_alias` matches across systems. Only seeded rows can ever be returned. | `…0170`, test 12-15 |
| G-63 | `terminology_reviews` (append-only; UPDATE/DELETE refused by trigger) + `api_propose_terminology_change` and `api_decide_terminology_review`, both gated on a new `terminology.review` permission at the facility, audited. **The named clinical reviewer is not appointed here** — that is the human G-63/G-68 asks for; the permission can be granted to that person alone. Approval records a decision; applying the code change remains a reviewed migration. | `…0171`, test 19-32 |
| G-64 | `unit_map` (curated local/UCUM units, audit-bound) + `api_list_unmapped_units()` → `{unit, source_table, occurrences}` for distinct units in observations and medication requests that are not mapped. Reported, not silently un-interpretable. | `…0170`, test 16-18 |

Both new public tables carry `authz.audit_row()`; both new writing RPCs declare
`p_organization_id`, so the shared `audit_trigger_gate_test` (19 ok) and `tenant_rpc_gate_test`
(5 ok, "offenders: none") stay green.

## Unproven / out of scope

- No human usability or clinical review session has run; no named clinical reviewer has signed a
  terminology change.
- FHIR conformance beyond the structural contract above is unverified — no external validator.
- The export is not rate-limited by a dedicated read bucket; it inherits the read-limit gap (G-18,
  P-06 partial). Wire it with the other expensive reads when that queue is worked.
- `terminology.review` refusal codes have no sentence in `apps/hospital-web/src/lib/errors.ts`
  yet (shared file, owned by another lane): `not_authenticated`, `not_authorized`,
  `patient_not_found`, `invalid_terminology_change`, `rationale_required`, `unknown_code_system`,
  `invalid_decision`, `review_not_pending`, `review_already_decided`, `terminology_review_immutable`.
  Add them in the PR that surfaces a terminology screen; until then a screen that calls these
  RPCs renders the code alone.
