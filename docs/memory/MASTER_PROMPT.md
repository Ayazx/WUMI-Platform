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
  - reception: CNIC/health-card lookup via `api_lookup_patient`
  - worklist: counts + open orders, today's patients, draft encounters
- API layer: `/api/v1/patients/lookup`, `/api/v1/worklist` (thin wrappers).
- Verified authorization: clinic_admin → `not_authorized`; doctor → record.
- Mobile app untouched in `Ayazx/WUMI-V1.01` (999 tests, 1192 pgTAP assertions).
- Local stack: `npx supabase@3.0.0 start` in the mobile repo; API `127.0.0.1:64321`.

## Next slices, in order

1. Domain API surface in the database: `/api/v1` contracts served by Supabase RPCs
   plus a thin Next.js route layer; OpenAPI in `packages/api-contracts`.
2. Reception workspace: patient search, register, book, queue — real RPCs.
3. Clinical workspace: cork board, encounter, orders, results, e-Rx.
4. Financial: invoices, payments, receipts (Engine 1), then rails ledger (Engine 2).
5. Offline: durable queue + sync states in the workstation.
6. AI gateway: draft notes, record summary, provenance.

## Environment facts

- Flutter 3.44.2 at `~/flutter`; JDK 17 at `~/jdk-17`; Android SDK at
  `~/Library/Android/sdk`; AVD `wumi34` (API 34) — API 36 image never boots here.
- Emulator reaches host at `10.0.2.2`; browser at `127.0.0.1`.
- Staff TOTP codes: `wumi-health/scripts/dev_totp_codes.sh`.
- Seeded password for every role: `Wumi@DevTest2026`.
- Tests: `flutter test`, `npx supabase@3.0.0 test db` in the mobile repo.
