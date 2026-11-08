# Terminology Standards

Doc ID: WUMI-HC-004 · v1.0 · Verified against the live schema 2026-11-08.

## 1. What exists

| System | Storage | Evidence |
|---|---|---|
| ICD-10 | `codes` / `code_systems`; `encounter_diagnoses` | FK-validated by `fhir_schema` M4 and `terminology_seed` |
| LOINC | `analyte_reference_catalog`, `panel_components`, `analyte_value_sets` | reference ranges and panels are LOINC-shaped |
| RxNorm / ATC | `rxnorm_atc_class`, `formulary_ingredients`, `drug_interactions` | `authz.resolve_ingredient_rxcuis` resolves RxCUIs |
| UCUM | unit columns on `observations`, `medication_requests` | unit strings, not a coded system |
| PMDC specialties | `specialties`, `practitioner_specialties`, `authz.pmdc_specialty_code` | local code set |
| Allergen cross-map | `allergen_cross_map` | maps allergen → ingredient |

## 2. Rules

- **TM-01** A coded value is validated against its code system before storage.
  A bad code is rejected by FK, not by a UI dropdown.
- **TM-02** Free text is allowed and stored as text, explicitly marked. It is
  never silently assigned a code.
- **TM-03** AI may suggest a code; it may not write one into a signed record
  without clinician confirmation (HC-10).
- **TM-04** Unit strings are normalised to UCUM where a mapping exists. An
  unmapped unit rejects a result rather than importing a number with a guess.
- **TM-05** A terminology update is a migration with a diff and a test, never an
  in-place edit on a live database.
- **TM-06** Deprecated codes stay resolvable for historical records.

## 3. Licensing and availability — unresolved

| System | Status |
|---|---|
| ICD-10 | WHO ICD-10 is free to use; the **local clinical modification** (if any) must be confirmed before claiming a specific edition |
| LOINC | free under the LOINC license, attribution required |
| RxNorm | US-centric; licensing/availability for Pakistan `[PENDING VERIFICATION]` |
| SNOMED CT | **not used**; requires national membership/licence. Do not claim or embed it until a licence exists |
| UCUM | free, no licence issue |

No claim of "SNOMED-coded" or "RxNorm-normalised" may appear until the licence
position is confirmed in writing. Today the product uses ICD-10, LOINC-shaped
analytes, RxNorm identifiers in reference data, and UCUM units.

## 4. Gaps

| ID | Gap |
|---|---|
| G-60 | No ValueSet/CodeSystem artifacts for FHIR export |
| G-61 | No terminology version pinning per record (a code's meaning can drift) |
| G-62 | No synonym/alias search across systems |
| G-63 | No clinical review process for a code-set change |
| G-64 | Unit normalisation is partial; unmapped units are rejected but not reported |
