# How to see each backend capability working

**Status:** written 2026-11-17. Every line assumes a freshly reset local database and the seeded
accounts in `docs/prompts/BACKEND-COMPLETION-MASTER-PROMPT.md` §11. A line is here only when a named
test or a measured browser observation proves it. "Works" here does **not** mean usable by real
clinics — there have been no user sessions.

Sign in at `http://127.0.0.1:3100/login` with `clinic.admin@wumihealth.dev` /
`Wumi@DevTest2026` plus the TOTP from `node scripts/dev-totp.mjs clinic.admin@wumihealth.dev`,
unless a different account is named.

| Package | How to see it |
|---|---|
| P-01 identity & access | `/sessions` shows the current device and states the token window; sign out another device and its row disappears. `scripts/access_review.sql` prints every membership with its validity. Membership writes are refused outside the RPCs (pgTAP `access_matrix_membership_test.sql`). |
| P-02 front desk | `/reception`, search `35201-1222333-4`: masked CNIC, birth **year**, no clinical section, no route labelled "Open chart". Every lookup is audited (pgTAP `front_desk_identity_lookup_test.sql`). |
| P-03 author reads own visit | `/visits/ec000000-0000-0000-0000-0000000000f6` as `doctor@wumihealth.dev` opens the signed note and offers an addendum; a different doctor at the same facility is refused. Narrow-scope DENYs in `author_reads_own_visit_test.sql` and `auth_boundaries_security_test.sql`. |
| P-04 merge | `/merge`, merge app id `MRG-E2E-2` into the seeded Dev Patient; the duplicate's URL lands on the survivor with a banner. `api_list_merged_into` lists children; no row is moved or deleted (ADR-0012). |
| P-05 offline | In the app, queue a write while offline, restart: the row survives and its raw bytes contain none of the plaintext (`test/core/outbox_conflict_test.dart`). **Not live end to end**: production enqueue sites still pass `baseVersion = 0`, so device-to-device conflict detection is unproven. |
| P-06 rate limits | `select * from authz.rate_limit_unwired();` reports only the three named pre-auth pins. The 46 read budgets and the two-directional gate are asserted by `read_limits_coverage_test.sql`; every ceiling is an unmeasured judgement. |
| P-07 freeze + incidents | `/operations` → "Stop all writes" with a reason, then `/queue` still opens (reads live) while a booking is refused with `facility_frozen`. Log, acknowledge and resolve an incident on the same screen. `tests/operations.spec.ts`. |
| P-08 gates | `npm run lint` fails on a planted palette literal or a PHI-shaped log argument — both gates self-test on every invocation. `tenant_rpc_gate_test.sql` carries a permanent planted violation that assertion 3 must catch. |
| P-09 FHIR + terminology | `select public.api_export_fhir_bundle('<patient id>')` behind the chart gate; `fhir_export_test.sql` compares 27 seeded resources field by field to `docs/interop/fixtures/golden-bundle.json`. Structural validation only — no external FHIR validator was run. |
| P-10 scheduling recovery | `/schedule`, book a slot already taken: the desk offers alternative times from the engine's own projection; pick one and the booking succeeds. With two sessions open, claim an inbox item in one and watch the other label it `claimed` without reload (`tests/schedule-recovery.spec.ts`). The 30s poll interval is `[UNVERIFIED]`, not a measured p95. |
| P-11 verification | `/reception?q=35201-1222333-4`: the identity badge names the provider and date, or reads "Not checked". "Verify CNIC (Mock verifier (development))" starts an event; the banner says the provider has not answered. NADRA never appears as usable (ADR-0011). A crafted `?ok=verified` cannot claim a verdict (`tests/verification.spec.ts`). |
| P-12 compliance | `api_list_processors()` shows the register (no table grant); `api_get_lineage('observations', '<id>')` walks result → report → order → visit; the patient's chart and export state the same privacy-notice version. Archive: `api_archive_encounter` / `api_restore_encounter` move rows without deleting (`archive_tier_test.sql`). |
| P-13 clinical safety | **Not demonstrable**: no clinical reviewer has signed a contraindication policy. Read `docs/clinical/CONTRAINDICATION-POLICY.md`; the database already hard-stops contraindicated dispenses (`dispense_test.sql` assertion 15), while the desk copy still promises an override — that contradiction is the gap. |
| P-14 decision notes | Read `docs/decisions/G-42-retention.md`, `G-44`, `G-47`, `G-50`, `G-66` and `G-85`. Each ends with a decidable question and a named signing role. No code changed for these items. |

## What a stranger still cannot verify

No real clinic, no paying customer, no measured p95, and no usability or screen-reader session. A
green test here proves a rule held on seeded data, not that the product is fit for a clinic.
