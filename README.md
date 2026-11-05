# Wumi Platform (monorepo)

Two applications, one core. See `docs/architecture/PLATFORM_MAP.md`.

| Path | What | Status |
|---|---|---|
| `apps/hospital-web` | Hospital/clinic workstation (Next.js) | scaffolding |
| `apps/desktop` | Flutter Desktop — only where scanner/printer/offline kiosk demands it | not started |
| `services/ai-gateway` | Model routing, policy, provenance | not started |
| `packages/api-contracts` | OpenAPI specs shared by every client | not started |
| `database` | Domain schemas, migrations, seeds | not started |

The existing mobile app stays in its own repo (`Ayazx/WUMI-V1.01`) until it needs
shared contracts. It is not moved here.

## Ground rules

1. Wumi Core owns the business rules. No client re-implements registration, booking, billing or consent.
2. PostgreSQL is the system of record; every schema change is a migration.
3. FHIR R4 is the interoperability boundary, not the internal schema.
4. Every important state transition is auditable.
5. Every client handles network failure explicitly.
6. Architecture-changing decisions get an ADR in `docs/decisions/`.
