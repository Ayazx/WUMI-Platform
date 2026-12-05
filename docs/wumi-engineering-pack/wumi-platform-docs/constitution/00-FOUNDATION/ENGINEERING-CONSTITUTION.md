# Engineering Constitution

Doc ID: WUMI-ENG-001 · Version 1.0 · Status: in force · Owner: CTO function
Applies to: all Wumi code, schemas, and infrastructure.

## 1. The single rule that produces the others

**The database is the only place where clinical, identity, and money rules are
allowed to be true.**

Everything else — Flutter, Next.js, future services — is a presentation of rules
that already exist in PostgreSQL and are enforced there. A UI that hides a button
is a courtesy. A policy, a constraint, or a `SECURITY DEFINER` function is the
guarantee.

Evidence this is already how Wumi works: 60 tables, 102 RLS policies, 127
`api_*` RPCs, and 12 `authz` tables in the local database
(`docker exec … psql` count, 2026-11-07).

## 2. Normative rules (MUST / MUST NOT)

### 2.1 Data and authorization

- R-01 Every table holding patient, clinical, or financial data MUST have RLS
  enabled and a named policy set (`p_<table>_<action>`).
- R-02 Writes that carry clinical or financial meaning MUST go through a
  `SECURITY DEFINER` function in `public` that re-checks authority, writes one
  `authz.audit_log` row, and raises `P0001` with a machine-readable message on
  refusal. Clients MUST NOT write those tables directly.
- R-03 A new table MUST be added to the audit-coverage allow-list or given an
  audit trigger; `supabase/tests/audit_trigger_gate_test.sql` fails otherwise.
- R-04 Tenant scope MUST be an argument of every cross-facility read RPC; a
  `NULL` organization MUST raise `invalid_argument`, never silently widen.
- R-05 Patient narrative and identity columns MUST be encrypted at rest
  (`*_cipher` via `authz.encrypt_phi`) and read back only through
  `authz.decrypt_phi` inside a function that checks access.
- R-06 Every schema change MUST be a numbered migration in
  `wumi-health/supabase/migrations/`; no ad-hoc DDL against a live database.
- R-07 A migration MUST be replayable from empty: `supabase db reset` then
  `supabase test db` green is the acceptance test for schema work.

### 2.2 Application code

- R-08 Server-side authorization is the default. A page MAY hide a control by
  role; it MUST NOT rely on that to protect data.
- R-09 Every write action MUST surface its refusal reason to the user as text
  (`?err=`), not as an unhandled exception page. Evidence: `patients/[id]/actions.ts`.
- R-10 No secret, key, or token in source. Local values live in gitignored
  `config/dev.json` / `.env.local`; hosted values live in the platform's secret
  store.
- R-11 No new dependency without a one-line justification in the PR body: what
  it replaces, what it costs, and what happens if it disappears.
- R-12 Every non-trivial branch, loop, or money/security path ships with one
  test that fails if the rule is removed.
- R-13 A known limitation gets a `shortcut:` comment naming the limit and the
  trigger to fix it. Silent limitations are defects.
- R-14 Public API responses MUST keep their shape stable; a breaking change
  requires a new version (`/api/v2/...`) or an ADR.

### 2.3 Frontend surfaces

- R-15 Clinical screens MUST render from server-side reads (RSC, server action,
  or RPC) so a client with stale JS cannot show stale clinical state.
- R-16 Every list that can be long MUST paginate at the RPC, not in the browser.
- R-17 Loading, empty, and error states are part of the component, not an
  afterthought: a screen that can fail MUST say why it failed.

### 2.4 Testing and release

- R-18 `npm run build`, `flutter analyze`, `flutter test`, and
  `supabase test db` MUST pass before merge.
- R-19 A UI slice is not done until it has been exercised against the real local
  stack (browser or emulator), not only type-checked.
- R-20 Deck numbers, screenshots, and marketing copy are never acceptance
  criteria. Acceptance is a test or a measured command.

## 3. Anti-patterns that have already caused defects here

| Anti-pattern | What it caused | Rule |
|---|---|---|
| Trusting a table's readability | Clinicians had no read path for `encounters`; narrative columns are encrypted and the SELECT policy is patient-self | R-02 |
| Audit action strings guessed | `'CREATE'` violated `audit_log_action_check`; every invoice create failed | R-02 |
| `STABLE` on an audited read | `INSERT is not allowed in a non-volatile function` | R-02 |
| Permission assumed to exist | `billing.manage` was super_admin-only, so no clinic could bill | R-04 |
| Enumerating from a UI | Patient could list the org's invoices until the RPC gated it | R-08 |

