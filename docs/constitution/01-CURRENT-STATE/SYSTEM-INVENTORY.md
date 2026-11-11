# Current-State System Inventory

Doc ID: WUMI-CS-001 · v1.0 · Measured 2026-11-07 against the local stack.
Status labels: **verified** (exercised end-to-end), **implemented** (code +
tests, not exercised in this inventory), **partial**, **absent**.

## Components

| Component | Repo | Runtime | Status |
|---|---|---|---|
| Patient/staff mobile app | `Ayazx/WUMI-V1.01` (Flutter 3.44.2) | Android (release APK verified) | verified |
| Clinical/workstation web app | `Ayazx/WUMI-Platform` · `apps/hospital-web` (Next 16.4.5, React 19.3) | Node, production build | verified |
| Database + auth + storage | Supabase CLI 3.0.0, PostgreSQL, GoTrue, Storage | Docker, ports 6432x | verified |
| Marketing site | `wumi-health-launchpad` (React + Tailwind + shadcn) | Vercel | implemented |
| Local mail sink | Mailpit | Docker | verified |

## Measured facts (commands, not estimates)

| Fact | Value | How |
|---|---|---|
| Migrations | 135 | `ls supabase/migrations \| wc -l` |
| pgTAP test files / assertions | 55 / 1254 | `npx supabase test db` (2026-11-11, from a clean `db reset`) |
| Dart tests | 999 passing, 1 skipped | `flutter test` (2026-11-05) |
| Dart source files | 398 | `find lib -name '*.dart'` |
| Public tables / RLS policies | 63 / 103 | `pg_tables` / `pg_policies` |
| `api_*` RPCs | 130 | `pg_proc` |
| `authz` tables | 12 | `information_schema.tables` |
| Workstation e2e tests | 19 (7 smoke + 12 axe) | `npx playwright test` |

## What actually works end-to-end (verified in a browser or emulator)

- Staff sign-in with password + TOTP → `aal2`; middleware blocks typed URLs.
- Reception lookup by 13-digit CNIC or card token.
- Booking a slot, arriving a patient (creates the encounter), no-show, cancel.
- Clinician workspace: consent-gated summary, draft encounter, orders, e-Rx,
  care thread.
- Billing: draft → lines → issue (frozen) → partial payment → paid.
- Rails: 2.5% take accrued with each payment.
- Lab and pharmacy inboxes: claim an order or prescription.
- Patient app: sign-in, health card, timeline, 5 visits, 2 reports, 10 meds.

## What is absent

Billing receipts/print, payout settlement, lab result entry, pharmacy dispense
past the interaction gate, offline write queue for clinical actions (deliberate
— see `02-ARCHITECTURE/OFFLINE-FIRST-ARCHITECTURE.md`), AI gateway, WhatsApp,
NADRA, FHIR export/import, insurance/claims, procurement, inventory, research
engine.
