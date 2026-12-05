# Capability Matrix

Doc ID: WUMI-CS-003 · v1.0 · Evidence in `01-CURRENT-STATE/SYSTEM-INVENTORY.md`.

Legend: ✅ verified end-to-end · 🟡 implemented, not exercised in this pass ·
🟠 partial · ⬜ absent.

| Capability | Mobile | Workstation | Notes |
|---|---|---|---|
| Password + TOTP staff auth | ✅ | ✅ | aal2 enforced by middleware |
| Patient lookup (CNIC / card) | ✅ | ✅ | two doors since P-02: clinical `api_lookup_patient` (encounter.write) and the desk's `api_lookup_patient_demographics` (identity.lookup, masked CNIC, year of birth only, audited) |
| Patient registration | ✅ | ⬜ | `api_register_patient` |
| Consent grant / revoke | ✅ | ⬜ | vault + record shares |
| Break-glass access | 🟡 | ⬜ | reason ≥10 chars, audited |
| Encounter drafting & signing | ✅ | ✅ | ciphertext narratives |
| Diagnoses on encounter | 🟡 | ⬜ | `api_add_encounter_diagnosis` |
| Lab order | ✅ | ✅ | `api_create_service_request` |
| e-Rx | ✅ | ✅ | `api_create_medication_request` |
| Drug/allergy safety check | ✅ | 🟠 | check runs; ack payload not ported |
| Lab inbox claim | 🟡 | ✅ | |
| Lab result entry | ✅ | ✅ | `tests/write-path.spec.ts` orders, results, releases, and asserts the result is final |
| Pharmacy dispense | ✅ | 🟠 | step-up + interaction gate |
| Appointment booking | ✅ | ✅ | slot engine, overbook rule |
| Front-desk queue | ✅ | ✅ | arrive → encounter |
| Invoicing | ⬜ | ✅ | Engine 1 |
| Payments | ⬜ | ✅ | cash/card/transfer/wallet |
| Rails take (2.5%) | ⬜ | ✅ | Engine 2 ledger |
| Receipts / print | ⬜ | ✅ | `/billing/[id]/receipt`; asserted by the a11y sweep and the write-path spec |
| Offline write queue | ✅ 4 eligible ops, backoff, dead-letter | ⬜ | clinical writes deliberately never queued (OFF-01) |
| Identity verification | ✅ | 🟠 | the desk starts an event and shows its status; what it may offer comes from `api_list_identity_services`. The only reachable provider is the local mock, so no real identity is ever verified (G-77) |
| Record export (patient-held copy) | ✅ | ✅ | `/api/patients/[id]/export` → `wumi-record-<app>-<date>.json`; 403 for a patient the caller cannot read |
| Session list / revoke | ✅ | ✅ | `/sessions`; copy states that already-issued tokens live until they expire |
| Merge / unmerge | ⬜ | ✅ | `/merge`; ADR-0012, a recorded relationship, never a move |
| Facility freeze + incidents | ⬜ | ✅ | `/operations`; a freeze stops writes and not reads (G-52, G-54) |
| Processor register / lineage | ⬜ | ⬜ | RPCs only (`api_list_processors`, `api_get_lineage`) — no screen, deliberately (G-46, G-49) |
| AI anything | ⬜ | ⬜ | |
| WhatsApp / NADRA / FHIR | ⬜ | ⬜ | |

## Reading the gaps

The patient app is ahead on clinical depth (results, dispense, consent). The
workstation is ahead on money and desk operations. Neither is ahead on
interoperability, offline, or AI — those are greenfield.

## How the workstation cells were checked (2026-11-15)

A ✅ here means a browser test or an RPC-level suite exercises it, not that the code
exists. The rows corrected in this pass were wrong in the same direction — the matrix
understated the workstation, and an understated matrix is still a false one:

| Row that changed | Why it changed |
|---|---|
| Patient lookup | a second, smaller door exists for the desk (masked CNIC, year of birth, audited); the old note said clinician-only |
| Lab result entry | `tests/write-path.spec.ts` orders, results and releases end to end |
| Receipts / print | `/billing/[id]/receipt` ships and is in the a11y sweep |

Rows added rather than corrected: identity verification, record export, sessions, merge,
freeze/incidents, and the two RPC-only surfaces (processors, lineage) whose absence of a
screen is a decision, not an omission.

**What this matrix still does not claim:** any ✅ is "works end to end on seeded data in one
market, one currency, one language, one facility archetype". Zero real clinics, zero paying
customers, zero usability sessions and zero screen-reader sessions have exercised any of it.
