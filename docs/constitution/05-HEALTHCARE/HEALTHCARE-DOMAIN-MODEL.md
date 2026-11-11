# Healthcare Domain Model

Doc ID: WUMI-HC-001 · v1.0 · Grounded in the 60 real tables (see
`01-CURRENT-STATE/DATABASE-INVENTORY.md`). No entity below is invented; every
row names the table that holds it today.

## 1. The spine

```
patient ──< encounter ──< encounter_diagnoses >── conditions
                │
                ├──< observations           (vitals, results attached to an encounter)
                ├──< service_requests ──< service_request_targets   (lab, imaging)
                ├──< medication_requests ──< medication_request_targets  (pharmacy)
                ├──< encounter_addenda      (immutable corrections)
                └──< attachments, provenance
diagnostic_reports ──< observations (result values)
medication_dispenses  (what the pharmacy actually handed over)
allergy_intolerances  (patient-scoped, checked at order and dispense time)
episode_of_care       (groups encounters across time)
```

## 2. Entities and their invariants

| Entity | Table | Invariant |
|---|---|---|
| Patient | `patients` | Identity is CNIC-anchored where available; name is never a key; the uuid is the only key (ADR-0010) |
| Identity verification | `identity_verifications` | An event, not a flag: provider, service, outcome, cost, consent, requesting facility |
| Identifier | `patient_identifiers` | One active national id per patient; history retained |
| Encounter | `encounters` | Belongs to one patient, one facility, one practitioner; narrative is ciphertext |
| Diagnosis on encounter | `encounter_diagnoses` | Coded (ICD-10) where possible; free text allowed but marked |
| Condition | `conditions` | Longitudinal problem list; may span encounters |
| Observation | `observations` | Value is ciphertext; unit is UCUM; reference range attached |
| Allergy | `allergy_intolerances` | Checked before every medication order and dispense |
| Service request | `service_requests` | Lab/imaging order; routed via `service_request_targets` |
| Diagnostic report | `diagnostic_reports` | Draft → signed; only signed results are clinically final |
| Medication request | `medication_requests` | e-Rx; routed via `medication_request_targets` |
| Dispense | `medication_dispenses` | What was actually given; step-up authenticated |
| Consent | `consents`, `pdpb_consents` | Scoped, revocable, evaluated at read time |
| Provenance | `provenance` | Who/what created a clinical row, including AI drafts |
| Episode | `episode_of_care` | Groups encounters for continuity of care |
| Addendum | `encounter_addenda` | Corrections are appended; the original is never rewritten |

## 3. Lifecycle rules

- **HC-01** A clinical fact is never updated in place once signed. Corrections
  are addenda. This is why `encounter_addenda` exists.
- **HC-02** A lab order moves `ordered → claimed → resulted → signed`. A result
  that is not signed is shown as provisional everywhere it appears.
- **HC-03** A prescription moves `created → claimed → dispensed | refused`.
  `refused` requires a reason; `dispensed` requires step-up authentication and a
  passed interaction check or a recorded override.
- **HC-04** An allergy or interaction override requires actor, timestamp, and a
  non-empty reason (S-04). A bare acknowledgement is not an override.
- **HC-05** A wrong-patient association is a release blocker. Every write that
  takes a patient id re-checks that the caller can see that patient.
- **HC-06** Units are explicit. A dispense unit must match the request's
  `dose_unit` when `dispense_unit` is null. Unit conversion is never implicit.
- **HC-07** Timestamps are recorded at the moment of the clinical act, not at
  the moment of sync. An offline write carries its device time plus a received
  time; both are stored.
- **HC-08** AI-produced text enters as a draft with a `provenance` row and cannot
  become signed content without a named clinician's approval (AI Constitution).

## 4. What the domain model does not yet have

Absent tables, each needing an ADR before a migration:

- insurance / coverage / claims / claim responses
- procurement, purchase orders, stock, inventory movements
- receipts (a payment has no printable document today)
- payouts and settlement periods for rails
- research consent and de-identification
- WhatsApp conversations and message state
- AI runs, prompt versions, evaluation results
- FHIR resource mapping and external identifiers beyond CNIC

## 5. Coding and terminology

- ICD-10 is the diagnosis coding target; `codes` / `code_systems` hold reference
  data.
- LOINC for lab analytes (`analyte_reference_catalog`, `panel_components`).
- RxNorm/ATC for medications (`rxnorm_atc_class`, `formulary_ingredients`).
- UCUM for units.
- **HC-09** A code is validated against its system before storage. A free-text
  diagnosis is stored as text and marked, never silently given a code.
- **HC-10** AI may suggest a code. It may not write one into a signed record
  without clinician confirmation.

## 6. Companion documents

| File | Covers |
|---|---|
| `FHIR-R4-STANDARDS.md` | resource mapping, what "FHIR-shaped" does not mean, validation rules |
| `TERMINOLOGY-STANDARDS.md` | ICD-10 / LOINC / RxNorm / UCUM inventory and licensing status |
| `CLINICAL-DATA-INTEGRITY.md` | seven integrity guarantees, provenance, known weaknesses |
| `CLINICAL-SAFETY.md` | hazard log H-01…H-10 and the safety case per high-risk path |
| `PATIENT-IDENTITY.md` | identity, deduplication (absent), consent as part of identity |
| `NADRA-NISHAN-INTEGRATION.md` | blocked: what must be obtained before any code |
