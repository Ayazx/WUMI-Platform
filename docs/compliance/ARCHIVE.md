# Archive tier — cold encounters, moved not deleted

**Status:** written 2026-11-17 · P-12 · gap G-48
**Source of truth:** `public.encounters_archive` + `authz.archive_settings`, both in `wumi-health/supabase/migrations/20261117000176_archive_tier.sql`.
**Evidence:** `wumi-health/supabase/tests/archive_tier_test.sql` (pgTAP, 22 assertions).
**Not a retention policy.** G-42 remains an unsigned decision note — `docs/decisions/G-42-retention.md`.

## What this is

A reversible move. An encounter whose last clinical event is older than a configured age is copied
into `public.encounters_archive`, then removed from `public.encounters`. The archive row keeps the same
`id`, patient, organization, clinical fields and ciphertexts (re-bound to the archive table). Restore
is the inverse: copy back with ciphertexts re-bound to `encounters`, then remove the archive row.
Both directions are ordinary audited INSERT/DELETE rows.

Nothing is deleted in either direction: `count(encounters) + count(encounters_archive)` is conserved,
and the test asserts it. Nothing is anonymised, and no retention period is chosen by this code.

## The configured age is a judgement, not a law

`authz.archive_settings` holds one row:

| Column | Value |
|---|---|
| `age_threshold` | `2 years` |
| `is_legal_retention_period` | `false` |
| `note` | Says plainly this is an operational cold-data guess, not a legal period; names G-42; marks legal minimums `[UNVERIFIED]` |

Two years was picked because it is a plausible point at which a chart goes cold. **No source, regulator
or contract was consulted.** It is a configuration value a founder can change, and the `false` flag plus
the note exist so nobody mistakes it for a signed policy. Changing it moves the archive boundary; it
does not authorise deletion, and it does not close G-42.

Why an `authz` table rather than a GUC or code constant: the threshold has to be queryable and auditable
(the table carries `authz.audit_row()`), and the "not a legal period" flag has to travel with it.

## Why not native partitioning

Ten tables carry FKs to `encounters(id)` (observations, service_requests, medication_requests,
attachments, invoices, encounter_documentation, …). On PostgreSQL a partitioned table's UNIQUE
constraint must include the partition key, so partitioning by an `archived` flag would remove the bare
UNIQUE(id) those FKs need; re-keying ten FKs in one migration is a rewrite nobody asked for. A separate
archive table gives the same "gone from active, present in archive" contract with no FK churn and a
one-call restore. Revisit if a future Postgres lifts the UNIQUE restriction.

## The honest limit — an encounter with children is not archived

A DELETE from `encounters` would either be refused by a `NO ACTION` FK or silently cascade into
`encounter_documentation`/`attachments`. Both destroy or detach clinical data. So
`authz.encounter_has_dependents` (derived from `pg_constraint`, so future FKs are covered) refuses with
the stable code `encounter_has_dependents`, and the age sweep counts these as `skipped_referenced`.

Consequence: a finished encounter with observations, orders, prescriptions or reports attached stays in
the active table. A whole-graph archive (encounter + its children, in FK order) is a separate future
piece of work. This tier is lossless by refusing the unsafe case, not by forcing it.

## Tenant boundary, PHI and audit

- **RLS** on `encounters_archive` admits a row only to the patient it belongs to or to an active member
  of that row's `organization_id` with `encounter.write`. The test proves both halves under
  `SET LOCAL ROLE authenticated`: tenant B's archived row is invisible to a tenant A user, tenant A's is
  visible.
- **RPCs** additionally check the caller's permission at `p_organization_id` *and* that the target row's
  `organization_id` equals that argument, so a borrowed permission at facility A cannot move or list
  facility B's row.
- **PHI binding carries over.** `note_cipher`, `reason_narrative_cipher` and `assessment_cipher` have
  the same `authz.bind_row_cipher` triggers on the archive table; move/restore re-bind to the destination
  table's context so the envelope check still holds and `decrypt_phi` returns the same plaintext.
- **Audit** is not an extra log: the move emits `DELETE` on `encounters` + `INSERT` on
  `encounters_archive`; restore emits `INSERT` on `encounters` + `DELETE` on `encounters_archive`.
  All four land in the append-only `authz.audit_log`, so a reviewer can reconstruct every movement.

## How to see it working

On a freshly reset database, in SQL (or through the RPCs from a clinic account with `encounter.write`):

```sql
-- an old finished encounter with no child rows
select public.api_archive_encounter('<org-id>', '<encounter-id>');
select * from public.api_list_archived_encounters('<org-id>');   -- row is here
select count(*) from public.encounters where id = '<encounter-id>';   -- 0
select public.api_restore_encounter('<org-id>', '<encounter-id>');
select count(*) from public.encounters where id = '<encounter-id>';   -- 1

-- what the configured boundary would move, without moving anything:
select * from public.archive_old_encounters(null, true, 100);
```

The age sweep `public.archive_old_encounters(p_age, p_dry_run, p_limit)` is a maintenance function, not a
client RPC (no `api_` prefix, no grant to `authenticated`). `p_age = null` means "use the configured
value". It is deliberately **not scheduled**: turning the judgement into a nightly job is an operator
decision that belongs with a signed retention policy, and G-42 has not signed one.

## Refusal codes a client must render with a sentence

`not_authenticated`, `not_authorized`, `encounter_not_found`, `not_archived`, `already_archived`,
`already_active`, `encounter_has_dependents`. All `P0001`. The workstation's refusal copy lives in
`apps/hospital-web/src/lib/errors.ts`; a new code without a sentence renders as a bare code there.

## What is still missing

1. **G-42 is undecided.** No period is signed; the 2-year value is a judgement. `[PENDING LEGAL]`
2. **No whole-graph archive** for encounters with child rows — see the limit above.
3. **No scheduler.** The sweep is manual; enabling it is part of a signed retention decision.
4. **No legal hold (G-50).** A patient on hold is not yet excluded from the sweep; adding that exclusion
   is the G-50 package's job, and it must consult this table before any move.
5. **No screen.** The three RPCs are reachable and tested but no workstation surface calls them yet —
   that is frontend polish, not a backend gap.
