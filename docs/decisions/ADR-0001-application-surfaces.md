# ADR-0001 — Application surfaces and stack

**Status:** accepted · 2026-11-05

## Context

Wumi has a working Flutter mobile app (393 Dart files, 54 RLS tables, 999 app
tests, 1192 pgTAP assertions) built against Supabase. Hospital, lab and pharmacy
staff need a workstation application that runs all day on shared Windows PCs.

## Decision

| Surface | Stack | Why |
|---|---|---|
| Mobile | Flutter (existing repo `Ayazx/WUMI-V1.01`) | Works, tested, not rewritten |
| Hospital/workstation | **Next.js + React** | Dense grids, keyboard nav, central deploy (one update for every PC), large hiring pool |
| Desktop | Flutter Desktop, only for hardware-bound kiosks (scanner, printer, instrument, offline shifts) | Reuses Dart/Supabase code; not mandatory for every user |
| Public site + patient portal | Next.js, separate surface | Keeps marketing/booking out of the clinical app |
| Data | PostgreSQL (Supabase retained) | Existing schema, RLS, 129 migrations stay valid |
| API contracts | OpenAPI, versioned `/api/v1/*` | One contract for all clients |

## Rejected

- **Flutter Web for the workstation** — dense tables/forms and browser printing are weaker than the React ecosystem; would also force every client through one framework.
- **Electron/Tauri shell as the primary surface** — a desktop binary does not by itself provide offline; complicates central deployment.
- **Rewriting mobile in React Native** — discards a working, tested codebase for no functional gain.

## Consequences

- Two frontend languages (Dart + TypeScript) to maintain.
- Shared logic must live in the database/API, never duplicated per client.
- The React app must not touch Supabase tables directly for clinical or financial writes — it goes through domain endpoints.
