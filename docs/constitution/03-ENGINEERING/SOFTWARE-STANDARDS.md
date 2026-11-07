# Software Standards

Doc ID: WUMI-ENG-002 · v1.0 · Status: in force · Applies to Dart, TypeScript,
SQL. Rules R-01…R-20 live in `00-FOUNDATION/ENGINEERING-CONSTITUTION.md`; this
file says what acceptable code looks like in each language.

## 1. What "acceptable" means here

A file is acceptable when a competent engineer who has never seen Wumi can:

1. tell what it is responsible for from its first 20 lines,
2. find every place it touches the database or the network,
3. predict what happens when that call fails,
4. change one behaviour without editing three unrelated files.

If any of the four fails, the file is wrong regardless of test coverage.

## 2. Universal rules

- **U-01** One reason to change per file. A screen file that also builds SQL, or
  an RPC that also formats currency, is a defect.
- **U-02** Names carry domain meaning: `recordPayment`, `claimServiceRequest`,
  `encounter_draft`. No `handleClick`, `data2`, `tmp`, `Manager`, `Helper`.
- **U-03** No silent catch. A caught error either recovers with a stated rule,
  rethrows with context, or becomes a user-visible message. `catch (_) {}` is
  rejected in review.
- **U-04** No dead code. Commented-out blocks are deleted; git remembers.
- **U-05** No global mutable state outside a provider/store that owns it.
- **U-06** Time is UTC at rest, local only at render. Money is integer minor
  units (paisa) at rest, formatted only at render. Both are already true in
  `invoices`/`payments` — keep them true.
- **U-07** Idempotency: any write that can be retried by a human or a queue takes
  a natural key (invoice number, appointment slot, request id) and refuses a
  duplicate rather than creating a second row.
- **U-08** Every dependency added needs a one-line justification in the PR:
  what it replaces, its cost, and what happens if it vanishes (R-11).

## 3. TypeScript / Next.js

Measured baseline: `strict: true`, `isolatedModules`, path alias `@/*`,
Next 16.4.5, React 19.3, five runtime dependencies
(`@supabase/ssr`, `@supabase/supabase-js`, `next`, `react`, `react-dom`).

- **TS-01** `any` is not allowed. `unknown` plus a narrowing check, or a typed
  row interface per RPC result.
- **TS-02** RPC results are typed at the call site. A `data as Foo` cast without
  a null check is a defect: PostgREST returns `null` on error.
- **TS-03** Supabase errors are inspected (`error` first, then `data`). A
  `data!.x` on a nullable result is rejected.
- **TS-04** Server actions return `{ok: true}` or redirect with `?err=<code>`;
  they never throw into the React tree for an expected refusal (R-09).
- **TS-05** A server component reads; a client component interacts. A client
  component that fetches clinical state directly is rejected (R-15).
- **TS-06** No new runtime dependency without an ADR when it is a framework,
  state manager, or data layer. Current state managers: none — React state and
  server reads only. Keep it that way until a measured need appears.
- **TS-07** `export const instant = false;` marks a route that must not be
  prerendered under `cacheComponents`; `dynamic` is the wrong export here.
- **TS-08** Formatting is not hand-rolled: one `formatPkr`-style helper per app,
  not per file.

## 4. Dart / Flutter

Measured baseline: 398 files under `lib/`, 999 passing tests, `flutter_lints`
plus `riverpod_lint`, `missing_required_param`/`missing_return` as errors,
`avoid_print` on.

- **D-01** Every new widget with logic ships a widget test. Pure layout may ship
  without one; a branch may not.
- **D-02** No `Color(0xFF…)` outside `lib/core/theme/app_color_tokens.dart`
  (existing rule D-08). Read tokens through `context.wumiColors` /
  `colorScheme`.
- **D-03** No `print`. Use the project logger.
- **D-04** Repository/provider layers own IO; widgets own presentation. A widget
  that calls `supabase.from(...)` is a defect.
- **D-05** Offline paths are explicit: a write that may queue returns a status
  the UI can render (`local`, `syncing`, `confirmed`, `conflict`), not a bool.
- **D-06** A new model class is immutable with `copyWith`; no mutable fields on
  a domain model.
- **D-07** Generated files (`.g.dart`, `.freezed.dart`) are committed and never
  hand-edited.

## 5. SQL

- **SQL-01** Migrations are numbered, additive, and replayable from empty
  (R-06, R-07). Never edit a migration that has been applied anywhere.
- **SQL-02** Every `SECURITY DEFINER` function starts with
  `SET search_path = public, authz` and ends with an explicit authority check
  that raises `P0001` with a machine-readable message.
- **SQL-03** Functions that write audit rows are `VOLATILE`. An audited read is
  still volatile — `STABLE` broke encounter history once.
- **SQL-04** No `SELECT *` in an RPC that returns to a client. Column sets are
  explicit so a schema change cannot leak a new cipher column.
- **SQL-05** Every new table gets RLS + policies + an audit-coverage entry in the
  same migration (R-01, R-03).
- **SQL-06** Money arithmetic is integer or `numeric`, never `float`.
- **SQL-07** A new rule gets a pgTAP test in the same PR (R-12). The test asserts
  the refusal as well as the success.

## 6. Review checklist (paste into every PR)

```
[ ] rule has a test that fails without it
[ ] refusal path exercised and message shown to the user
[ ] no new dependency, or ADR/justification line present
[ ] audit row written for every clinical/financial change
[ ] RLS/policies present for any new table
[ ] npm run build && flutter analyze && supabase test db green
```
