# Database Standards

Doc ID: WUMI-ENG-004 · v1.0 · Scope: `wumi-health/supabase/`. The database is
the only place clinical, identity, and money rules are allowed to be true
(`02-ARCHITECTURE/SYSTEM-ARCHITECTURE.md`).

## 1. Measured baseline (2026-11-07)

132 migrations · 60 public tables · 102 RLS policies · 127 `api_*` RPCs ·
12 `authz` tables · 55 pgTAP files / 1254 assertions, all green.

## 2. Schemas

| Schema | Owns | May be written by |
|---|---|---|
| `public` | domain tables, `api_*` RPC surface | RPCs only (clients have no write policies on PHI/money) |
| `authz` | permissions, role helpers, audit log, PHI crypto | `SECURITY DEFINER` functions |
| `vault` | key material | Supabase Vault / migration only |
| `auth`, `storage` | Supabase-managed | Supabase |

## 3. Table rules

- **DB-01** Every table has `id uuid default gen_random_uuid()`,
  `created_at timestamptz not null default now()`. Clinical rows also carry
  `updated_at` maintained by trigger, not by the client.
- **DB-02** Every PHI column is `*_cipher bytea` and is read only through
  `authz.decrypt_phi` inside an authority-checked function. A plaintext clinical
  column is a defect (S-02).
- **DB-03** Every table has RLS enabled and named policies
  `p_<table>_<action>_<scope>`. The audit-coverage gate test fails the build if a
  PHI table is uncovered.
- **DB-04** Money tables (`invoices`, `invoice_lines`, `payments`, `rail_rates`,
  `rails_entries`) carry SELECT policies only. No write policy exists, so a
  client cannot write them even if it bypasses the UI. This is deliberate.
- **DB-05** Append-only means enforced: `authz.audit_log` and `rails_entries`
  have no UPDATE/DELETE path. Corrections are new rows.
- **DB-06** Foreign keys are real. No orphan rows by convention; `on delete` is
  chosen explicitly (restrict for clinical, cascade for join tables).
- **DB-07** Status columns are `text` with a `CHECK` list, not enums — a new
  status is a migration, and the check is the documentation.
- **DB-08** Reference data (`codes`, `drug_interactions`, `service_catalog`) is
  seeded in migrations or `seed.sql`, never edited by hand in a live database.

## 4. Function rules

- **DB-09** Public surface is `api_<verb>_<noun>`; helpers are `authz.*` or
  unprefixed `private_*` and are not granted to `authenticated`.
- **DB-10** Signature: `api_x(p_... , p_organization_id uuid)` — `p_` prefix on
  every argument, so a column name can never shadow a parameter.
- **DB-11** Every function declares `SET search_path = public, authz` and
  `SECURITY DEFINER`, and its first statement is the authority check.
- **DB-12** Refusals raise `P0001` with a machine-readable message
  (`contraindicated_blocked`, `invalid_argument`, `insufficient_authority`,
  `not_found`, `conflict`). The UI switches on that string; it is an API
  contract, not a log line.
- **DB-13** Audit verb is one of `INSERT | UPDATE | DELETE | READ`
  (`audit_log_action_check`). `CREATE` broke every invoice creation once.
- **DB-14** An audited function is `VOLATILE`, including reads. `STABLE` on an
  audited read fails at runtime.
- **DB-15** Functions that touch money run in one transaction and lock the row
  they mutate (`for update`) before checking outstanding balance.
- **DB-16** No function returns a `*_cipher` column to a client.

## 5. Migration rules

- **DB-17** Filename: `YYYYMMDDNNNNNN_description.sql`, monotonically increasing.
  Current head: `20261106000132_rails_ledger.sql`.
- **DB-18** Additive by default: new table, new column nullable, new function.
  Dropping or renaming needs an ADR and a two-step deploy (add, backfill,
  switch reads, drop later).
- **DB-19** A migration that backfills must be re-runnable or guarded
  (`where col is null`).
- **DB-20** Acceptance for schema work is exactly: `supabase db reset` then
  `supabase test db` green, then the affected workflow exercised on the local
  stack (R-07, R-19).

## 6. Indexing and query rules

- **DB-21** Every foreign key used in a list query has an index.
- **DB-22** List RPCs take `p_limit` (default 50, hard max 200) and
  `p_before timestamptz` or `p_offset`; the client never receives an unbounded
  set (R-16).
- **DB-23** No `SELECT *` in a client-facing RPC (SQL-04).
- **DB-24** A slow RPC is diagnosed with `explain (analyze, buffers)` recorded in
  the PR, not by guessing.

## 7. Tenant isolation

- **DB-25** `p_organization_id` is required on every cross-facility read. `NULL`
  raises `invalid_argument`; it never silently widens (R-04).
- **DB-26** Membership is checked through `authz.is_active(user, org)` — not
  through a JWT claim, because a claim can be stale after suspension.
- **DB-27** Cross-tenant leakage is a release blocker, and its test lives in
  `supabase/tests/` as a negative assertion (a patient cannot list the org
  ledger; an unaffiliated staff cannot read a chart).

## 8. Retention and backup (status)

Retention windows are not yet defined per data class — tracked as G-05. Local
backup/restore has never been rehearsed; RPO/RTO are unset. Until both exist, no
production launch. Stated plainly rather than implied as done.
