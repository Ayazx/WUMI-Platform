# Project memory (durable facts — read first, every session)

Last updated: 2026-11-05

## What exists

- **Mobile app:** `Ayazx/WUMI-V1.01` — Flutter 3.44.2, Supabase, 9 seeded roles, staff roles require TOTP (`scripts/dev_totp_codes.sh` prints live codes).
- **Local stack:** `npx supabase@3.0.0 start` in that repo; API `127.0.0.1:64321`, Studio `64323`, Mailpit `64324`.
- **Measured baseline:** 129 migrations · 54 tables all under RLS · 96 policies · 27 audited tables · 999 Dart tests · 1192 pgTAP assertions.
- **Gap analysis:** `WUMI-V1.01/docs/PRODUCT_GAP_ANALYSIS.md` — what the deck promises vs what the code does. Headline: no billing, no payment rails, no research consent, no market adapters, no AI.

## This repo

Monorepo for the workstation/web platform. Empty by design except docs — the first
app (`apps/hospital-web`) is being scaffolded.

## Conventions

- Domain endpoints under `/api/v1/<domain>`; clients never write clinical or financial tables directly.
- Patient ID is Wumi-generated; CNIC/passport are attributes.
- Every schema change is a migration; every state transition is audited.
- Architecture decisions get an ADR before code.
- Money and clinical records are never last-write-wins.

## Known gotchas

- **Next 16 workstation, dev mode:** client components do not hydrate under `next dev`
  on this machine (HMR websocket fails, no hydration, forms fall back to native GET).
  Verify UI behaviour against `npm run build && npx next start -p 3001`.
- Pages that read cookies need `export const instant = false;` (`dynamic` is rejected
  when `cacheComponents` is on).
- The workstation API layer must call the `api_*` RPCs; role checks live there.
  A clinic admin calling `api_lookup_patient` correctly returns `not_authorized` —
  use a clinician account to exercise lookup.
- Emulator on this Intel Mac: API 36 image never boots; use AVD `wumi34` (API 34, 4 GB, 6 cores). Debug builds ANR under load — use release/profile for demos.
- Android emulator reaches the host stack at `10.0.2.2:64321`, not `127.0.0.1`.
- Local GoTrue stores TOTP secrets in `auth.mfa_factors.secret` (dev only, never in a hosted project).
