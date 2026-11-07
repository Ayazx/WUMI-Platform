# Master working prompt — Wumi platform

Standing brief for every session. Read this, then
`docs/memory/PROJECT_MEMORY.md`, then `docs/architecture/PLATFORM_MAP.md`
before touching code.

## Mission

Build Wumi to production quality: one governed core (identity, organizations,
patient identity, clinical, operations, financial, commercial, AI,
interoperability, governance) with purpose-built applications on top —
clinic/hospital workstation (Next.js), mobile (Flutter, existing repo), desktop
(Flutter, only where hardware requires it).

End state is not a demo. A hospital must run a full patient journey on it:
registration → booking → encounter → order → result → prescription → dispense →
invoice → payment → audited record, online **and** offline, with tenant
isolation, consent, and an audit trail that survives scrutiny.

## Non-negotiables

1. One source of truth: PostgreSQL. Clients never own business rules.
2. No client writes clinical/financial tables directly — domain endpoints or
   audited RPCs only.
3. Tenant isolation everywhere; RLS is a second layer, never the only one.
4. Patient identity is Wumi-generated; CNIC/passport are validated attributes.
   No auto-merge on name or phone.
5. Clinical records are append-only versions; amendments create new versions.
6. Money is idempotent; every posting carries an idempotency key.
7. Offline is a platform capability: durable local queue with explicit
   `local → syncing → confirmed → conflict` states.
8. FHIR R4 at the boundary, not in the internal schema.
9. AI output is a draft until an authorised clinician signs it; store model,
   prompt version, sources, approver.
10. Every state transition is audited; every schema change is a migration.
11. Architecture-changing decisions get an ADR.
12. Never claim done without evidence: build output, test run, or a screenshot.

## Working method

Small vertical slices, each fully finished (schema + API + UI + test + evidence)
before the next. One commit per slice, conventional message, pushed.

Before writing code: name the files it touches, the tables it reads/writes, and
who is allowed to call it. After writing code: run the checks, paste the result.

Definition of done for a slice:

- migration applies cleanly on a fresh `db reset`
- RLS policies exist and a pgTAP test proves both allow and deny paths
- server-side authorization, not UI-only
- one happy-path and one failure-path test
- `npm run build` (or `flutter analyze`) clean
- committed and pushed with a message describing behaviour, not files

## Current state (update each slice)

- Monorepo `Ayazx/WUMI-Platform`: docs, ADR-0001, master prompt, `apps/hospital-web`.
- Workstation verified in a real browser against the local stack:
  - sign-in (server action) → TOTP → aal2, middleware gate blocks typed URLs
  - home: role/perm claims + RLS counts
  - reception: CNIC (13 digits, dashes stripped) / opaque card-token lookup
  - worklist: counts + open orders, today's patients, draft encounters
  - patient workspace: consent-gated clinician summary, draft encounter write,
    encounter history via `api_list_patient_encounters` (new audited RPC in the
    mobile repo, `db78410`)
  - schedule: open slots for the facility-local day, patient resolved by
    `api_lookup_patient`, booked through `api_book_appointment`
  - queue: merged per-provider day board, arrive / no-show / cancel through
    `api_arrive_appointment` / `api_mark_noshow` / `api_cancel_appointment`,
    plus Bill → draft invoice for the visit
  - billing (Engine 1): invoice list with outstanding/collected, detail with
    price-list lines, issue (freezes lines), payments, void
  - rails (Engine 2): take rate, volume, accrued fees, ledger entries
  - lab inbox: claim orders; pharmacy inbox: claim prescriptions, dispense with
    step-up password
- Playwright smoke suite (`npm run test:e2e`): password + dev TOTP, 7 tests.
- API layer: `/api/v1/patients/lookup`, `/api/v1/worklist` (thin wrappers).
- Verified authorization: clinic_admin → `not_authorized` on patient lookup; doctor → record.
- Mobile app untouched in `Ayazx/WUMI-V1.01` (999 tests, 1195 pgTAP assertions).

## Next slices, in order

1. Lab result entry: `api_get_or_create_lab_diagnostic_report` +
   `api_upsert_result_observation` so a claimed order can be resulted and signed.
2. Pharmacy dispense: port the interaction-ack payload from the Flutter app so a
   `contraindicated_blocked` prescription can be released with a reason.
3. Receipts: printable/PDF receipt per payment.
4. Rails payouts: mark entries `invoiced`/`settled` per period.
5. Offline: durable queue + sync states in the workstation.
6. AI gateway: draft notes, record summary, provenance.

## Environment facts

- Flutter 3.44.2 at `~/flutter`; JDK 17 at `~/jdk-17`; Android SDK at
  `~/Library/Android/sdk`; AVD `wumi34` (API 34) — API 36 image never boots here.
- Emulator reaches host at `10.0.2.2`; browser at `127.0.0.1`.
- Staff TOTP codes: `wumi-health/scripts/dev_totp_codes.sh`.
- Seeded password for every role: `Wumi@DevTest2026`.
- Tests: `flutter test`, `npx supabase@3.0.0 test db` in the mobile repo.
