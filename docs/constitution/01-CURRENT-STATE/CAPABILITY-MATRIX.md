# Capability Matrix

Doc ID: WUMI-CS-003 · v1.0 · Evidence in `01-CURRENT-STATE/SYSTEM-INVENTORY.md`.

Legend: ✅ verified end-to-end · 🟡 implemented, not exercised in this pass ·
🟠 partial · ⬜ absent.

| Capability | Mobile | Workstation | Notes |
|---|---|---|---|
| Password + TOTP staff auth | ✅ | ✅ | aal2 enforced by middleware |
| Patient lookup (CNIC / card) | ✅ | ✅ | clinician-only RPC |
| Patient registration | ✅ | ⬜ | `api_register_patient` |
| Consent grant / revoke | ✅ | ⬜ | vault + record shares |
| Break-glass access | 🟡 | ⬜ | reason ≥10 chars, audited |
| Encounter drafting & signing | ✅ | ✅ | ciphertext narratives |
| Diagnoses on encounter | 🟡 | ⬜ | `api_add_encounter_diagnosis` |
| Lab order | ✅ | ✅ | `api_create_service_request` |
| e-Rx | ✅ | ✅ | `api_create_medication_request` |
| Drug/allergy safety check | ✅ | 🟠 | check runs; ack payload not ported |
| Lab inbox claim | 🟡 | ✅ | |
| Lab result entry | ✅ | ⬜ | |
| Pharmacy dispense | ✅ | 🟠 | step-up + interaction gate |
| Appointment booking | ✅ | ✅ | slot engine, overbook rule |
| Front-desk queue | ✅ | ✅ | arrive → encounter |
| Invoicing | ⬜ | ✅ | Engine 1 |
| Payments | ⬜ | ✅ | cash/card/transfer/wallet |
| Rails take (2.5%) | ⬜ | ✅ | Engine 2 ledger |
| Receipts / print | ⬜ | ⬜ | |
| Offline write queue | ✅ 4 eligible ops, backoff, dead-letter | ⬜ | clinical writes deliberately never queued (OFF-01) |
| AI anything | ⬜ | ⬜ | |
| WhatsApp / NADRA / FHIR | ⬜ | ⬜ | |

## Reading the gaps

The patient app is ahead on clinical depth (results, dispense, consent). The
workstation is ahead on money and desk operations. Neither is ahead on
interoperability, offline, or AI — those are greenfield.
