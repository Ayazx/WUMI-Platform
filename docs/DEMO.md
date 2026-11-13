# Demo runbook — the workstation, end to end

A demo is a claim. This file exists so the claim is repeatable and so nobody
improvises a number that the database cannot back.

Everything below runs on the local stack. Nothing here is hosted, and no step
has been rehearsed with an outside observer — so the demo shows what the software
does, not that a clinician found it usable.

## Before the demo

```bash
cd wumi-health && scripts/demo-reset.sh
```

That resets the database to the seeded state and prints the TOTP codes. Do it
**after** any test run: the Playwright write-path tests really do order a test and
dispense a script, and their fixtures (`CBC panel E2E-<timestamp>`) would otherwise
show up in the patient record on screen.

The reverse is also true, so the order is: `db reset` → `npx playwright test` →
`db reset` → demo. The suite reads the seeded rows, and this walkthrough mutates
them — it books the day's open slots and closes the open encounter, after which the
patient record is deliberately not readable.

Then start the workstation:

```bash
cd wumi-platform/apps/hospital-web && npm run build && npm run start -- -p 3100
```

Open <http://127.0.0.1:3100/login>. Password for every seeded account:
`Wumi@DevTest2026`. A fresh 6-digit code: `cd wumi-health && scripts/dev_totp_codes.sh doctor@wumihealth.dev`.

`lab.admin@` and `patient@` have **no verified TOTP factor** in the seed — their
sign-in fails. Use `lab.tech@` for the lab.

Lookup is gated on `encounter.write`, so a front-desk administrator
(`clinic.admin@`, `hospital.admin@`) is refused at Reception: today it is a
clinician surface (G-83). Use `nurse@` or `doctor@` for that step.

## The loop, in the order a patient walks it

Each step is a real write to Postgres. Nothing is mocked, and every screen reads
through the same `api_*` RPC the Flutter app uses.

| # | Desk | Sign in as | Do this | What proves it worked |
|---|------|-----------|---------|----------------------|
| 1 | Overview | `clinic.admin@` | Read the four tiles | Each count is a live read; a desk your role lacks shows "—", not 0 |
| 2 | Reception | `nurse@` | Look up the dev patient by CNIC `3520112223334` (13 digits) | One record, found by identifier; nothing is shown until it matches |
| 3 | Queue | `clinic.admin@` | **Arrive** a booked appointment | Status flips to `arrived`; the Overview "in the waiting room" tile follows |
| 4 | Clinician | `doctor@` | Open the patient → **Order a test**, **Prescribe** | Both appear under "This encounter" |
| 5 | Lab | `lab.tech@` | Claim the order → enter the 4 analytes → **Sign and release** (re-enter your password) | The report goes `final`; the order goes `completed` |
| 6 | Clinician | `doctor@` | Reload the patient | The result appears under **Recent results** with its values and flags — G-80: the provider who ordered it reads it, and its numbers, without a separate labs grant |
| 7 | Pharmacy | `pharmacist@` | Claim the script → if a safety panel appears, pick a reason per finding → **Dispense** (password) | Row leaves the inbox; the dispense is recorded with its acknowledgement |
| 8 | Queue → Billing | `clinic.admin@` | **Bill** the arrived appointment, then on Billing record a payment and open **Receipt** | The receipt prints, and says *Statement* until something is paid |
| 9 | Clinician | `doctor@` | Back on the patient, **Sign and close encounter** | The note becomes final and the record closes to them: the page says *"nothing on this patient is visible to you right now"*. Say why — access came from the open treatment relationship, which signing ends. Nothing is lost (G-84) |

Registration is not on this list because the workstation does not do it yet: new
patients are registered in the Flutter app (`api_register_patient`, from the
clinician's lookup screen). The workstation finds and works the record. Saying
that out loud is better than a demo that stalls looking for a button.

## What to say, and what not to say

Say: "every number on these screens is a database read under row-level security;
the workstation and the phone app share one schema."

Two details worth pointing at, because they are the product rather than the UI:

- **The abnormal flag is computed by the database on write** (`observations.interpretation`), against a reference range that the lab screen prefills from `analyte_reference_catalog`. That catalog is labelled *LAB-CONFIRMABLE PREFILL, NON-AUTHORITATIVE* (DF-48) — say that if asked, because it is true and because a lab must confirm ranges before clinical use.
- **The pharmacist cannot see a drug name until the script is claimed**, and a gating interaction must be acknowledged per finding, with a coded reason, or the server refuses the dispense.

Do not say the product is usable, accessible or fast. Those are unproven:
there are zero usability sessions, accessibility is automated axe only, and no
latency has been measured outside a laptop.

Three things on screen are deliberately incomplete — say so if asked:

- **A contraindicated interaction offers the same override picker as a major one** (G-82). That is a clinical policy decision, not a bug being hidden.
- **No surface calls the identity-verification RPCs yet** (G-77) — the substrate is tested, the screen is not built.
- **Printing has never been verified on paper** (G-04) — the receipt renders and prints from the browser, but no printed page has been checked.

## If a step fails

The refusal is the feature: the server refuses with a code, the screen renders it
as a sentence. If a button does nothing at all, that is a real defect — the
hydration gate (G-81) means a disabled button is expected for the first moment of
a page load, but never a click that silently vanishes.

Report the screen, the role, and the sentence on the strip.
