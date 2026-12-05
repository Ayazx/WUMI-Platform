# Clinical dashboard workflow requirements map

**Doc owner:** 07-clinical · **Task:** 05a73ec1 (HIVE Stage 8) · **Date:** 2026-11-17
**Repo:** `Ayazx/WUMI-Platform`, worktree branch `hive/07-clinical`
**Status:** document only — no code, no SQL, no push.

## 0. Scope and method

This document maps **five staff dashboards** to clinical (and integration-adjacent)
workflows that are **already specified** in two constitution sections:

- `docs/constitution/05-HEALTHCARE/` — healthcare domain model, clinical safety,
  clinical data integrity, patient identity, terminology, FHIR R4, NADRA.
- `docs/constitution/07-INTEGRATIONS/` — integration standards, appointment
  orchestration, WhatsApp, webhook standards, external healthcare systems.

Every clinical rule quoted below carries its source doc path and rule ID (e.g.
`HC-02`, `ID-04`, `LAB-01`). **No clinical rule is invented here.** The only
new content is (a) the dashboard anchoring, (b) an implementation status, and
(c) contradictions found between documents and code.

Other docs (`REMAINING.md`, `HOW-TO-SEE.md`, `ARCHITECTURAL-GAPS.md` §14,
`DEMO.md`, `08-SECURITY-AND-PRIVACY/ACCESS-CONTROL.md`) are used **only for
status evidence**, never as a source of clinical rules.

### Status vocabulary

| Label | Meaning used here |
|---|---|
| **implemented** | A serving code path exists and a named test or measured browser observation in the repository proves the clinical act end to end on seeded data. |
| **partial** | The database substrate or an RPC exists, but a surface, policy decision, external dependency, or named gap remains. |
| **planned** | Specified in 05-HEALTHCARE / 07-INTEGRATIONS, with no serving code path. |

`implemented` means "works on seeded data in one facility, one market, one
currency, one language" — exactly the limit stated in `docs/REMAINING.md`
("Claims this product may not make yet"). It does **not** mean fit for a real
clinic, usable, accessible to a human, or performant. No test suite was run for
this document; statuses are read from the named tests and from code inspection.

### The five dashboards are role anchors, not a navigation table

The five anchors are the five roles the workstation demo signs in
(`docs/DEMO.md` §"The loop"). They are **database role values** from
`docs/constitution/08-SECURITY-AND-PRIVACY/ACCESS-CONTROL.md` §2, not the demo
login email local-parts and not JWT claims:

| # | Dashboard anchor | DB role | Seeded login (`DEMO.md`) | Serving routes in `apps/hospital-web` | Permission domain (`ACCESS-CONTROL.md` §2) |
|---|---|---|---|---|---|
| 1 | Facility overview / operations | `clinic_admin` (also `hospital_admin`) | `clinic.admin@` | `/`, `/queue`, `/operations`, `/merge`, `/sessions`, `/billing`, `/rails` | `billing.manage`, `staff.view`, `audit.view` |
| 2 | Front desk / reception | `nurse` | `nurse@` | `/reception`, `/schedule`, `/queue` | `encounter.write`, `appointment.write` |
| 3 | Clinician | `doctor` | `doctor@` | `/worklist`, `/patients/[id]`, `/visits/[id]`, `GET /api/patients/[id]/export` | `encounter.write`, `service_request.write`, `medication_request.write`, `observation.write` |
| 4 | Laboratory | `lab_technician` (`lab_admin` oversees) | `lab.tech@` | `/lab`, `/lab/[orderId]` | `observation.write`, `diagnostic_report.write` |
| 5 | Pharmacy | `pharmacist` | `pharmacist@` | `/pharmacy` | `medication_dispense.write` (step-up, AC-08) |

Two boundaries, taken from the parallel architecture work (02-architecture ADR
in progress) and from the constitution:

- **Navigation authority is the database**, not this table. Visibility comes
  from `api_get_my_dashboard_capabilities(p_organization_id)` (courtesy only, ADR-0016 S-6) via
  `ACCESS-CONTROL.md AC-01/AC-02`; a UI link is a courtesy, never a control.
  This table is a *workflow index* and must not be implemented as a hardcoded
  five-link nav.
- **Patient is a separate surface**, not a sixth staff desk. Its workflows
  (own record, consents, vault, `AC-09`) are out of scope for this workstation
  map.

---

## 1. Facility overview / operations — `clinic_admin`

| Workflow | Source doc and rule | Status | Evidence / what remains |
|---|---|---|---|
| Desk appointment booking and slot conflict recovery | `07-INTEGRATIONS/APPOINTMENT-ORCHESTRATION.md` §1, rules **AO-01** (DB is single source of truth), **AO-02** (confirmation is a state transition), **AO-04** (double-booking prevented in the slot transaction) | **implemented** (desk path only) | `/schedule` → `api_book_appointment`; `api_get_available_slots`; `slot_alternatives_test.sql` (11 assertions), `tests/schedule-recovery.spec.ts`; gap **G-56 CLOSED** in `ARCHITECTURAL-GAPS.md` §14. |
| Queue arrive / no-show / cancel | `APPOINTMENT-ORCHESTRATION.md` §1 ("Desk queue"); **AO-01**, **AO-02** | **implemented** | `/queue` → `api_get_provider_schedule`, `api_get_appointment_patient_labels`; `api_arrive_appointment` atomic and resumable (doc §1); Overview tile is a live read of the same schedule. |
| Multi-channel confirmation, reminders, reschedule-by-reply, waitlist | `APPOINTMENT-ORCHESTRATION.md` §2 (none exist), rules **AO-03**, **AO-05**, **AO-06**, **AO-07**; `WHATSAPP-META-API.md` **WA-01…03**, **WA-17…20**; `WEBHOOK-STANDARDS.md` §4 | **planned** | Doc §2 states no WhatsApp channel, no SMS, no email, no delivery receipt, no reschedule-by-reply and no waitlist automation; `WEBHOOK-STANDARDS.md` §4: "No webhook endpoint exists". Acceptance §6 of `APPOINTMENT-ORCHESTRATION.md` is not met. The existing desk booking is deliberately not blocked by this (AO-05). |
| Duplicate detection / patient merge | `05-HEALTHCARE/PATIENT-IDENTITY.md` §4 and rule **ID-07**; `CLINICAL-DATA-INTEGRITY.md` **DI-07** | **partial** | `/merge` + `api_find_patient_for_merge` / `api_merge_patient`, 24 pgTAP assertions, gap **G-06 CLOSED** (`ARCHITECTURAL-GAPS.md` line 20). Implemented as a **recorded relationship with no row movement** (ADR-0012), which is *not* the row-moving mechanics written in `PATIENT-IDENTITY.md` §4 — see §3 below. Family-wide summary deliberately absent pending a consent decision (`REMAINING.md`). `ID-07` in that doc still reads "merge is absent" — stale. |
| Payment rails accrual (non-clinical, but specified in 07) | `07-INTEGRATIONS/INTEGRATION-STANDARDS.md` §3, rule **PAY-02** (provider fee as a separate auditable `rails_entries` row) | **implemented** for the internal accrual | 2.5% accrues inside `api_record_payment`; `/rails` reads `api_get_rails_ledger`. **PAY-01** (verified provider confirmation), **PAY-03** (reconciliation), **PAY-04** (refunds as new rows) remain **planned** — no external provider integrated (§3). |

**Not mapped from 05/07:** facility freeze and incident handling (`/operations`,
P-07 in `HOW-TO-SEE.md`), outbox status (G-12), session revocation (`/sessions`),
and archive screens are operational workflows sourced outside the two sections
in scope. They are real surfaces but have no clinical rule in 05-HEALTHCARE or
07-INTEGRATIONS, so none is attributed to those docs here.

---

## 2. Front desk / reception — `nurse`

| Workflow | Source doc and rule | Status | Evidence / what remains |
|---|---|---|---|
| Resolve a patient by 13-digit CNIC, demographics only | `PATIENT-IDENTITY.md` §2 (`api_lookup_patient`), rules **ID-01** (digits only, exactly 13), **ID-02** (front-desk path, not a clinical chart), **ID-03** (`not_found` on zero rows, surfaced defect on >1), **ID-04** (never full CNIC on a shared screen — last four) | **partial** | `reception/page.tsx` tries `api_lookup_patient_demographics` first and falls back to `api_lookup_patient` for clinicians; masked last four; birth **year** only; `front_desk_identity_lookup_test.sql`; `HOW-TO-SEE.md` P-02. **Not partial by code, but by policy**: `DEMO.md` lines 38–40 and gap **G-83** still say an administrator is refused at Reception and that Reception is a clinician surface. The code now offers a demographics door; the policy row has not been re-adjudicated. Do not widen `api_lookup_patient` to settle this — that is the security regression `ID-02` warns about. |
| Identity verification as an event, not a flag | `PATIENT-IDENTITY.md` rules **ID-08**, **ID-09**, **ID-10**, **ID-11**, **ID-13**, §5 (provider registry, provider disabled by default); `05-HEALTHCARE/NADRA-NISHAN-INTEGRATION.md` | **partial** | `reception/page.tsx` lists services/verifications (`api_list_identity_services`, `api_list_identity_verifications`); `reception/actions.ts` calls `api_start_identity_verification`; `identity_verification_test.sql`, `identity_services_test.sql`; `HOW-TO-SEE.md` P-11 demonstrates the mock verifier and the "Not checked" badge. The local mock is usable; `nadra_nishan` ships disabled and returns `verification_unavailable` — the correct ID-09 behaviour, **not** a licensed provider. Gap **G-07** is a wall (licence, sandbox, pricing, N-3 sub-tenancy, consent wording, legal review). Gap **G-77** in the register still claims "no surface calls the verification RPCs" — stale against the code. |
| Book an appointment from the desk | `APPOINTMENT-ORCHESTRATION.md` §1, **AO-01**, **AO-02**, **AO-04** | **implemented** (desk path only) | Same evidence as dashboard 1: `/schedule`, `api_book_appointment`, `tests/schedule-recovery.spec.ts`. No channel layer, so **AO-07** ledger rows are unexercised. |
| Send confirmation / reminder, handle patient reply, hand over to a human | `APPOINTMENT-ORCHESTRATION.md` §2/§4/§5, **AO-03**, **AO-05**, **AO-06**, **AO-07**; `WHATSAPP-META-API.md` **WA-01**, **WA-02**, **WA-03**, **WA-04**, **WA-06**, **WA-11**, **WA-20**; `WEBHOOK-STANDARDS.md` **WH-01…07** | **planned** | No Meta app, verified business, registered number, approved template or webhook endpoint (WHATSAPP §7; WEBHOOK §4). WA-12's signature algorithm is `[UNVERIFIED]` — do not implement from memory. BSUID→patient linking policy (WA-11) undecided. |
| Consent-bound access at read time | `PATIENT-IDENTITY.md` §6 ("revocation takes effect on the next read"), `CLINICAL-SAFETY.md` **H-10** | **implemented** at the data layer; **by design** the desk reads demographics only | The front-desk path deliberately exposes no chart, so there is no clinical section to gate. Consent enforcement lives in the chart RPCs (dashboards 3–5), not here. |

---

## 3. Clinician — `doctor`

| Workflow | Source doc and rule | Status | Evidence / what remains |
|---|---|---|---|
| Save, sign and correct an encounter | `HEALTHCARE-DOMAIN-MODEL.md` **HC-01** (a signed fact is never rewritten; corrections are addenda); `CLINICAL-DATA-INTEGRITY.md` guarantee 1, **DI-05** | **implemented** | `/patients/[id]` → `api_save_encounter`, `api_finalize_encounter`; `/visits/[id]` → `api_add_encounter_addendum`; `encounter_lifecycle_test.sql`; `HOW-TO-SEE.md` P-03. Residual decision **G-84**: an author reading their own signed note now ships, but the "chart closes to the signer" copy needs a decision. |
| Order a lab/imaging service | `HEALTHCARE-DOMAIN-MODEL.md` **HC-02**, §1 spine (`service_requests` → `service_request_targets`); `CLINICAL-SAFETY.md` §3 "Prescribing/resulting" chain | **implemented** | `/patients/[id]/actions.ts` → `api_create_service_request`; `ordering_provider_result_test.sql`, `lab_claim_test.sql`. The order→result relationship is re-checked at read (G-80 CLOSED). |
| Prescribe with allergy and interaction checking | `HEALTHCARE-DOMAIN-MODEL.md` **HC-03** (created → claimed → dispensed/refused), **HC-04** (override needs actor, time, non-empty reason); `CLINICAL-SAFETY.md` §3 "Prescribing" safety case, **H-02**, **CS-01**, **CS-02** | **implemented** at the data layer | `api_create_medication_request`; `medication_safety_test.sql`; H-02 marked ✅ in `CLINICAL-SAFETY.md` §1. Residual stated in that safety case and **not** a code defect: a patient with an unrecorded allergy is protected only by the workflow (ask, then record). |
| Read a released result, including values | `HEALTHCARE-DOMAIN-MODEL.md` **HC-02** (provisional until signed); `CLINICAL-SAFETY.md` **H-05**; `CLINICAL-DATA-INTEGRITY.md` guarantee 3 | **partial** | The ordering clinician reads the report *and its numbers* — G-80 CLOSED, `ordering_provider_result_test.sql` (8 assertions). The status display (provisional vs final) is still marked **partial** in `CLINICAL-SAFETY.md` H-05, so "provisional read as final" is not fully controlled. |
| Code diagnoses / observations under terminology rules | `TERMINOLOGY-STANDARDS.md` **TM-01…TM-06**; `HEALTHCARE-DOMAIN-MODEL.md` **HC-09**, **HC-10** | **partial** | FK validation, version pinning, alias search and unmapped-unit reporting ship (`terminology_test.sql`, 32 assertions; G-60/G-61/G-62/G-64 CLOSED per `ARCHITECTURAL-GAPS.md` §14). **G-63** (named clinical reviewer for `terminology.review`) is a human action. AI code suggestion into a signed record remains design-only (HC-10). |
| Portability / export of the record | `CLINICAL-DATA-INTEGRITY.md` **DI-08** (export is a read, audited as a read); `FHIR-R4-STANDARDS.md` §4, **FHIR-02**, **FHIR-04** | **partial** | `api_export_patient_record` + `GET /api/patients/[id]/export` (G-43 CLOSED, `patient_record_export_test.sql`, 8 assertions incl. no `_cipher` in the file). `api_export_fhir_bundle` emits 8 resource types behind the chart gate (G-14 CLOSED, `fhir_export_test.sql`, 12 assertions) — but **structural validation only**: no HL7 validator in CI, so **FHIR-03** cannot pass (`FHIR-R4-STANDARDS.md` §5); no consent-aware bundle, no `$validate`, no search, no round-trip import. |
| AI-produced text in the chart | `HEALTHCARE-DOMAIN-MODEL.md` **HC-08**; `CLINICAL-SAFETY.md` **H-08**, **CS-05**, **AI Constitution** | **planned** (design only) | `CLINICAL-SAFETY.md` §1 marks H-08 "design only"; no clinician dashboard surface accepts an AI draft. Do not add one without the named-clinician signature gate. |
| Family-level summary after a merge | `PATIENT-IDENTITY.md` §4 point 3; `REMAINING.md` "Family-level consent (G-06 tail)" | **planned / blocked on decision** | Resolver deliberately absent from `api_get_clinician_summary` and `api_get_care_thread`: a family-wide read would use one patient's consent to read a duplicate's rows. Needs a consent decision, not UI code. |

---

## 4. Laboratory — `lab_technician`

| Workflow | Source doc and rule | Status | Evidence / what remains |
|---|---|---|---|
| Claim order → enter draft result → sign → released final | `HEALTHCARE-DOMAIN-MODEL.md` **HC-02** (`ordered → claimed → resulted → signed`; unsigned shown as provisional everywhere); `CLINICAL-SAFETY.md` §3 "Resulting" safety case; `CLINICAL-DATA-INTEGRITY.md` guarantee 3 | **implemented** | `/lab` → `api_get_lab_inbox`, `api_accept_service_request`; `/lab/[orderId]` → analyte grid from `panel_components`, `api_upsert_result_observation`, then `publish_report` with step-up password (`lab/[orderId]/actions.ts`). `result_entry_test.sql`, `inbox_refresh_test.sql`; gap **G-10 CLOSED** (`ARCHITECTURAL-GAPS.md` line 29). `CLINICAL-SAFETY.md` §3 still says "no workstation result-entry screen (G-10)" — stale; see §3 below. |
| Abnormal flag computed on write from a reference range | `CLINICAL-DATA-INTEGRITY.md` **DI-06** (derived value stored with its formula/version or not at all); `TERMINOLOGY-STANDARDS.md` **TM-04** (UCUM units) | **implemented** with a stated non-authoritative input | The database computes `observations.interpretation`; the screen prefills the range from `analyte_reference_catalog`. `DEMO.md` line 71 labels that catalog "LAB-CONFIRMABLE PREFILL, NON-AUTHORITATIVE" (DF-48) — that is the honest copy, and the lab must confirm ranges before clinical use. `result_interpretation_onesided_test.sql`. **G-64**: unmapped units are rejected but not reported — data-quality feedback gap, not a wrong-number gate. |
| Units match and unknown units are rejected, not coerced | `TERMINOLOGY-STANDARDS.md` **TM-04**; `07-INTEGRATIONS/INTEGRATION-STANDARDS.md` **LAB-03**; `EXTERNAL-HEALTHCARE-SYSTEMS.md` §4 | **partial** | Unit strings are stored on `observations` and comparisons are enforced for the workstation path (H-04 ✅). The **import** path (LAB-03) has no adapter yet; unknown-unit rejection on import is specified, unbuilt. |
| Inbound reference-lab result matched by order id, quarantined if unmatched | `INTEGRATION-STANDARDS.md` §4 **LAB-01** (order id first, patient identifier second, never name similarity), **LAB-02** (imported results provisional until a lab professional signs), **LAB-04** (verify lab capability); `EXTERNAL-HEALTHCARE-SYSTEMS.md` §1/§4 (quarantine queue, six data-quality rejects) | **planned** | `INTEGRATION-STANDARDS.md` header: "no adapter is implemented"; "no interface may be implemented from a vendor's marketing page". No quarantine queue, no contract fixture, no HL7 v2/FHIR interface. |
| Imported result carries source provenance | `CLINICAL-DATA-INTEGRITY.md` **DI-02**; `FHIR-R4-STANDARDS.md` **FHIR-02** | **partial** | Two triggers write `provenance` (report going `final`, encounter insert), G-25 CLOSED with 3 assertions. **DI-02**'s imported-result source/request-id path has no importer to exercise it. |

---

## 5. Pharmacy — `pharmacist`

| Workflow | Source doc and rule | Status | Evidence / what remains |
|---|---|---|---|
| Claim prescription → step-up → interaction check → per-finding ack/refuse → dispense row → audit | `HEALTHCARE-DOMAIN-MODEL.md` **HC-03**, **HC-04**; `CLINICAL-SAFETY.md` §3 "Dispensing" safety case, **H-03**, **CS-01**, **CS-03**; `CLINICAL-DATA-INTEGRITY.md` guarantee 5 | **partial** | `pharmacy/page.tsx` + `pharmacy/actions.ts` → `api_get_dispense_draft`, `api_accept_medication_request`, `api_dispense_medication`; fresh `p_stepup_password`; per-finding `[{finding_id, coded_reason}]` ack (G-03 CLOSED); `dispense_test.sql` (assertion 15 = contraindicated hard stop), `dispense_write_boundary_test.sql`. The one live gap is **G-82**: `errors.ts` and `docs/constitution/03-ENGINEERING/API-STANDARDS.md` promise a contraindicated override that the RPC refuses; needs a named clinical safety officer (G-68) to sign one of the two options in `docs/clinical/CONTRAINDICATION-POLICY.md`. No code was changed for that gap. |
| Allergy check before order and dispense | `HEALTHCARE-DOMAIN-MODEL.md` §2 (`allergy_intolerances` "checked before every medication order and dispense"), **HC-04**; `CLINICAL-SAFETY.md` **H-02**, **CS-02** | **implemented** | `medication_safety` refusal with clinical-language reason; H-02 ✅. Residual is an unrecorded allergy — a workflow (ask and record), not a software check. |
| Dose unit match, no implicit conversion | `HEALTHCARE-DOMAIN-MODEL.md` **HC-06** (dispense unit must match `dose_unit` when `dispense_unit` is null); `INTEGRATION-STANDARDS.md` **LAB-03** analogue for imports | **implemented** | `pharmacy/actions.ts` takes the unit from `api_get_dispense_draft` (pharmacists have no direct SELECT on `medication_requests`); RPC rejects `unit_mismatch`. H-04 ✅. |
| Contraindication override policy (who may override, with what reason) | `docs/clinical/CONTRAINDICATION-POLICY.md` (the signed policy note, sourced from the **HC-04** / **CS-01** rule requirement); `REMAINING.md` G-82/G-68 | **planned — blocked on a named clinician** | The policy note records that the closed reason vocabulary, patient-facing copy and "[UNVERIFIED]" points have no answer. Database already hard-stops; no rule may be chosen by an agent. |
| Insurance / claims before invoice or dispense | `INTEGRATION-STANDARDS.md` §5 ("Absent. When built…"); `EXTERNAL-HEALTHCARE-SYSTEMS.md` §1 (pharmacy benefit / claims `[PENDING — payer dependent]`) | **planned** | No coverage table, claim document or payer contract format. A denial must never silently void a patient balance (§5). |

---

## 6. Cross-cutting rules that constrain all five dashboards

These are not extra workflows; they are the constitution rules that any change
to a dashboard must preserve.

| Constraint | Source doc and rule | Status |
|---|---|---|
| Database is the only place clinical rules are true; UI gating is courtesy | `00-FOUNDATION/ENGINEERING-CONSTITUTION.md` **R-01**, **R-02**, **R-08** | implemented (60 tables / 102 RLS policies / 127 `api_*` RPCs measured 2026-11-07) |
| Server-side reads only; stale client JS must not show stale clinical state | `ENGINEERING-CONSTITUTION.md` **R-15** | implemented (RSC + RPC throughout `apps/hospital-web`) |
| Every clinical change attributable; export audited as a read | `CLINICAL-DATA-INTEGRITY.md` guarantee 2, **DI-08** | implemented (audit trigger on 29 tables; `api_export_patient_record` writes `EXPORT`) |
| Provenance on clinical rows | `CLINICAL-DATA-INTEGRITY.md` **DI-02…04** | partial (report-final and encounter-insert triggers only; G-25 CLOSED) |
| Clinical act timestamps are act time, not sync time | `HEALTHCARE-DOMAIN-MODEL.md` **HC-07**; `CLINICAL-DATA-INTEGRITY.md` **DI-01** | partial (**DI-01** "currently untested"; offline conflict not live end to end, G-26/G-27) |
| Consent evaluated at read; revocation effective next read | `PATIENT-IDENTITY.md` §6; `CLINICAL-SAFETY.md` **H-10** | implemented at the data layer |
| Terminology validated by FK, never by a UI dropdown | `TERMINOLOGY-STANDARDS.md` **TM-01**, **TM-02** | implemented; G-63 reviewer still human |
| AI output is a draft until a named clinician signs | `HEALTHCARE-DOMAIN-MODEL.md` **HC-08**; `CLINICAL-SAFETY.md` **CS-05** | design only — no dashboard surface exists |
| Adapter never writes a domain table; outage never blocks the clinical core | `INTEGRATION-STANDARDS.md` **IN-01**, **IN-07** (`EXTERNAL-HEALTHCARE-SYSTEMS.md` **EXT-02**, **EXT-06**) | by construction (no adapters); untested against a real outage |

---

## 7. Contradictions found in the source material (not resolved here)

These are recorded so a dashboard builder does not silently pick the wrong
side. None is a new clinical rule and none is changed by this document.

1. `CLINICAL-SAFETY.md` §3 says "no workstation result-entry screen (G-10), so
   lab work is mobile-only". `/lab/[orderId]` exists and G-10 is **CLOSED**
   (`ARCHITECTURAL-GAPS.md` line 29). The safety-case sentence is stale.
2. `CLINICAL-SAFETY.md` §1 H-03 says "ack payload not ported to workstation —
   G-03". G-03 is **CLOSED** (line 17) and the per-finding payload is in
   `pharmacy/actions.ts`. Stale.
3. `DEMO.md` lines 38–40 and gap **G-83** say administrators are refused at
   Reception. `reception/page.tsx` now tries `api_lookup_patient_demographics`
   first. Policy row not re-adjudicated; `ID-02` still forbids widening the
   *clinical* lookup.
4. Gap **G-77** says no surface calls the verification RPCs.
   `reception/actions.ts` calls `api_start_identity_verification`; `HOW-TO-SEE.md`
   P-11 demonstrates it. Stale row.
5. `PATIENT-IDENTITY.md` §4 point 3 says a merge moves rows and leaves a
   tombstone. ADR-0012 implements a recorded relationship with **no row
   movement**. The doc describes an unimplemented design.
6. `HEALTHCARE-DOMAIN-MODEL.md` §4 and `FHIR-R4-STANDARDS.md` §5 say FHIR
   export / ValueSets are absent; `ARCHITECTURAL-GAPS.md` §14 closes G-14 and
   G-60…G-62. The export exists; external conformance still does not.
7. The one **live** contradiction with clinical consequence is **G-82**:
   refusal copy promises a contraindicated override the RPC refuses. It needs
   the named clinical safety officer, not an agent decision.

---

## 8. Evidence index (read-only inspection, no tests run)

Clinical rules / status:

- `docs/constitution/05-HEALTHCARE/{HEALTHCARE-DOMAIN-MODEL,CLINICAL-SAFETY,CLINICAL-DATA-INTEGRITY,PATIENT-IDENTITY,TERMINOLOGY-STANDARDS,FHIR-R4-STANDARDS,NADRA-NISHAN-INTEGRATION}.md`
- `docs/constitution/07-INTEGRATIONS/{INTEGRATION-STANDARDS,APPOINTMENT-ORCHESTRATION,WEBHOOK-STANDARDS,WHATSAPP-META-API,EXTERNAL-HEALTHCARE-SYSTEMS}.md`
- `docs/REMAINING.md`; `docs/operations/HOW-TO-SEE.md`; `docs/DEMO.md`
- `docs/constitution/13-ROADMAP/ARCHITECTURAL-GAPS.md` §14 plus rows G-03, G-06,
  G-10, G-14, G-25, G-43, G-56, G-58, G-80, G-83, G-77
- `docs/clinical/CONTRAINDICATION-POLICY.md`; `docs/security/SUPER-ADMIN-REACH.md`
- `docs/constitution/08-SECURITY-AND-PRIVACY/ACCESS-CONTROL.md` §2/§5

Code paths inspected (no edits):

- `apps/hospital-web/src/app/` — `page.tsx`, `reception/`, `schedule/`, `queue/`, `patients/[id]/`, `visits/[id]/`, `lab/`, `pharmacy/`, `billing/`, `rails/` (page and actions files)
- `apps/hospital-web/src/components/nav.tsx`

Named tests cited (not executed for this document):

- SQL: `dispense_test.sql`, `dispense_write_boundary_test.sql`,
  `medication_safety_test.sql`, `result_entry_test.sql`, `lab_claim_test.sql`,
  `ordering_provider_result_test.sql`, `front_desk_identity_lookup_test.sql`,
  `identity_verification_test.sql`, `identity_services_test.sql`,
  `fhir_export_test.sql`, `patient_record_export_test.sql`,
  `terminology_test.sql`, `slot_alternatives_test.sql`,
  `inbox_refresh_test.sql`, `encounter_lifecycle_test.sql`
- Playwright: `tests/write-path.spec.ts`, `tests/schedule-recovery.spec.ts`,
  `tests/verification.spec.ts`, `tests/records.spec.ts`

## 9. Handoff

- 02-architecture: this file supplies workflow/status evidence for the nav ADR;
  it is not a route-ownership proposal. Patient remains a separate surface.
- 03-backend: the RPC-to-tile inventory should read the "Evidence" column here
  for the clinical reason a tile exists; do not infer a new permission from a
  dashboard label.
- G-82 is the only item here that needs a named clinician before any code moves.
