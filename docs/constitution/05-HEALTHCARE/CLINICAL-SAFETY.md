# Clinical Safety

Doc ID: WUMI-HC-006 · v1.0 · A hazard-driven document. Wumi is not a certified
medical device; nothing here claims regulatory clearance.

## 1. Hazard log

| ID | Hazard | Cause | Severity | Control | Status |
|---|---|---|---|---|---|
| H-01 | Wrong patient's chart opened | identity resolved by name or a stale screen | Catastrophic | CNIC blind index, `has_patient_access` at write, masked identifiers | partial |
| H-02 | Allergy ignored | check bypassed or override without reason | Catastrophic | `medication_safety` refusal + reason required | ✅ |
| H-03 | Dangerous interaction dispensed | interaction check skipped | Catastrophic | `contraindicated_blocked` + per-interaction ack | ✅ (ack payload not ported to workstation — G-03) |
| H-04 | Wrong dose/unit | unit mismatch accepted | Major | unit match enforced | ✅ |
| H-05 | Provisional result read as final | status not shown | Major | status on every read | partial |
| H-06 | Unsigned note treated as signed | UI conflation | Major | draft/signed distinction required | partial |
| H-07 | Duplicate patient splits history | no merge | Major | none (ID-07) | ❌ |
| H-08 | AI text accepted as fact | no draft gate | Catastrophic | AI Constitution: draft-until-signed | design only |
| H-09 | Record lost on sync conflict | last-write-wins | Major | none (G-27) | ❌ |
| H-10 | Access without consent | consent check bypassed | Major | consent gate inside read path | ✅ |

Severity uses a standard clinical-risk scale; "Catastrophic" means death or
severe harm. A Catastrophic hazard with a partial control is a launch blocker.

## 2. Safety rules

- **CS-01** No safety check may be bypassed without a recorded actor, time, and
  non-empty reason (HS-02).
- **CS-02** A refusal message must name the hazard in clinical language
  ("allergy to penicillin recorded 2026-03-02"), not just a code.
- **CS-03** A safety-critical screen must not depend on a client-side check.
- **CS-04** Any change to a safety check requires a clinician reviewer's sign-off
  recorded in the PR.
- **CS-05** AI output is a draft until a named clinician signs (AI-01).
- **CS-06** A known hazard may ship only with a documented compensating control
  and a dated review.

## 3. Safety case for the three highest-risk paths

**Prescribing.** Order → allergy check → interaction check → refusal or accept →
audit. Verified by `medication_safety`. Residual: a patient with an unrecorded
allergy is not protected by any software; the mitigation is workflow (ask, and
record).

**Dispensing.** Claim → step-up password → interaction check → ack or refuse →
dispense row → audit. Verified by `dispense` and `dispense_write_boundary`.
Residual: the workstation cannot complete a blocked dispense (G-03), so a
pharmacist falls back to the mobile app — a workflow split that invites error.

**Resulting.** Order → claim → draft result → sign → visible as final. Verified
by `result_entry`. Residual: no workstation result-entry screen (G-10), so lab
work is mobile-only.

## 4. Clinical governance (absent)

There is no clinical safety officer, no incident review board, and no periodic
hazard review. For a product used in patient care, that is a gap in the
organisation, not only in the code (G-68).

## 5. Acceptance (not met)

1. H-07, H-08, H-09 have controls or the features are blocked.
2. G-03 and G-10 closed so one surface can complete the path.
3. A named clinical safety owner and a review cadence exist.
4. The hazard log is reviewed before every release that touches a check.
