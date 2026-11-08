# FHIR R4 Standards

Doc ID: WUMI-HC-003 · v1.0 · Status: internal model is FHIR-shaped; **no FHIR
interface exists**. Spec version verified: FHIR R4 = v4.0.1, "Mixed Normative and
STU" (`hl7.org/fhir/R4/resourcelist.html`, fetched 2026-11-08).

## 1. What is true today

12 public tables map to FHIR resources and each carries a `fhir_extensions`
column; `supabase/tests/fhir_schema_test.sql` (47 assertions) proves their
existence, RLS, and the cross-facility longitudinal read.

| Wumi table | FHIR R4 resource |
|---|---|
| `patients` | Patient (identifier = CNIC cipher + `app_id`) |
| `facilities` | Organization |
| `practitioners` | Practitioner |
| `consents` | Consent |
| `encounters` | Encounter |
| `service_requests` | ServiceRequest |
| `diagnostic_reports` | DiagnosticReport |
| `observations` | Observation |
| `medication_requests` | MedicationRequest |
| `medication_dispenses` | MedicationDispense |
| `provenance` | Provenance |
| `appointments` | Appointment |

Unmapped but present in the model: `allergy_intolerances` (AllergyIntolerance),
`conditions` (Condition), `episode_of_care` (EpisodeOfCare), `invoice*`/`payments`
(Invoice/PaymentNotice), `attachments` (DocumentReference), `authz.audit_log`
(AuditEvent). These are the next mappings.

## 2. What "FHIR-shaped" does not mean

It does **not** mean conformant. There is no CapabilityStatement, no
StructureDefinition, no Bundle, no search API, no `$validate`, and no validator
run. No document, deck, or website may say "FHIR compatible".

Relevant spec facts for the build (from the official R4 index): `Patient`,
`Observation`, `Bundle`, `OperationOutcome`, `CapabilityStatement`,
`StructureDefinition`, `CodeSystem`, `ValueSet`, `Parameters` are **normative**
in R4; `Encounter`, `DiagnosticReport`, `ServiceRequest`, `MedicationRequest`,
`MedicationDispense`, `Provenance`, `AllergyIntolerance`, `Condition` are
**Trial Use**. Conformance work must state which level it claims per resource.

## 3. Rules

- **FHIR-01** Mapping is one-way (Wumi → FHIR) until a round-trip test exists.
- **FHIR-02** Every exported resource carries `Provenance` naming the source row
  and actor; `meta.lastUpdated` comes from the row, never from export time.
- **FHIR-03** Validation runs against the official HL7 validator in CI. A profile
  claim without a validator run is not a claim.
- **FHIR-04** Cipher columns are decrypted only inside the export function, and
  the export writes one audit row per patient bundle.
- **FHIR-05** An imported resource is validated, mapped, and written through an
  `api_*` RPC — never inserted directly.
- **FHIR-06** Unknown or unmapped codes are preserved as `CodeableConcept.text`
  and flagged, never silently dropped.

## 4. Export shape (to be built)

`GET /fhir/r4/Patient/{id}/$everything` style bundle is the target: a
`Bundle.type = "searchset"` (or `document` for a signed summary) containing the
patient and their encounters, observations, reports, requests, and dispenses.
Only signed/provisional status is exported as-is — status is never upgraded on
export.

## 5. Blocked / missing

| Item | Missing | Implication |
|---|---|---|
| Validator in CI | nothing installed | FHIR-03 cannot pass |
| Terminology binding | no ValueSet/CodeSystem artifacts | codes export as text |
| Search parameters | none defined | no `_search` support |
| Round-trip import | absent | one-way only |
| Consent-aware export | absent | a full bundle could exceed what the patient consented to |

## 6. Acceptance (not met)

1. `Patient`, `Encounter`, `Observation` export and validate clean in CI.
2. Provenance present on every resource.
3. Consent scope filters the bundle.
4. One round-trip import of a synthetic bundle.
