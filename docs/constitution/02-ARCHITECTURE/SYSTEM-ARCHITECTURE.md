# System Architecture

Doc ID: WUMI-ARCH-001 · v1.0 · Supersedes nothing. See ADR-0001 for the surface
decision and its rejected alternatives.

## Shape

```
            ┌───────────────┐   ┌──────────────────┐   ┌──────────────────┐
            │ Flutter app   │   │ Workstation (web)│   │ Website (static) │
            │ patient+staff │   │ hospital/lab/phar│   │ marketing        │
            └───────┬───────┘   └────────┬─────────┘   └──────────────────┘
                    │  supabase-js       │ supabase-js + server actions
                    └──────────┬─────────┘
                               ▼
                ┌────────────────────────────────┐
                │ Supabase: GoTrue (auth, MFA)   │
                │ PostgREST → public.api_* RPCs  │
                │ RLS + authz.* helpers          │
                │ Encrypted PHI (*_cipher)       │
                │ authz.audit_log (append-only)  │
                └────────────────────────────────┘
```

## Boundaries and ownership

| Boundary | Owner | Rule |
|---|---|---|
| Clinical truth | PostgreSQL | No surface holds authoritative state |
| Identity & consent | `authz` schema + `api_*` | Consent gates inside functions, not screens |
| Money | `invoices`/`payments`/`rails_entries` | RPC-only writes, append-only after issue |
| Surface rendering | Each app | May cache for speed, never for truth |
| Integration adapters | Not built yet | MUST live outside domain tables (see `07-INTEGRATIONS`) |

## Why three surfaces

Flutter owns the patient handset and the staff handset (offline, camera, QR,
biometrics, printer). Next.js owns the desk: a receptionist or lab tech works on
a shared browser with a keyboard, needs dense tables, printing, and no install.
Flutter Desktop is reserved for hardware that genuinely requires it — scanner,
label printer, offline spooler. Rationale and rejected options: ADR-0001.

## The API layer, today

- Flutter calls `api_*` RPCs directly through `supabase-js`.
- Workstation calls the same RPCs from server actions and server components;
  two thin `/api/v1/*` routes exist (`patients/lookup`, `worklist`).
- No separate FastAPI/Node service is running. The prompt's target stack allows
  them; nothing in the current product requires a second runtime yet. Introducing
  one is an ADR-level decision (R-11, governance table).

## What must not happen

- A second source of clinical truth (cache, mobile SQLite, browser storage) that
  can diverge and be written back as if authoritative.
- Business rules duplicated in Dart and TypeScript. If a rule is needed in both,
  it belongs in an RPC.
- A service that bypasses RLS with the service-role key outside a `SECURITY
  DEFINER` function with its own authority check.
