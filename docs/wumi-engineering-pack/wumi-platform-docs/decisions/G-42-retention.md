# G-42 — Retention: how long is each record class kept, and what removes it

**Status:** NEEDS DECISION · decision note only, no code · 2026-11-15
**Gap:** G-42 (Critical) — "No retention policy. Next step: legal input, then a job with dry-run."
**Master prompt:** §3 decision-blocked · P-14.

## 1. The question, decided

For each record class in §2, state **(a)** the period after the last clinical event at
which the row stops being needed, **(b)** what happens at that point — nothing, anonymise,
or delete — and **(c)** who signed that period. Until (a) and (c) exist for a class, the
answer for that class is **keep forever**, and that is a written position rather than an
accident.

The question is *not* "build a retention job". It is "which periods are signed, and is the
schema able to report what a period would remove before anything removes it".

## 2. What exists today

**Nothing purges anything.** Grepping all 150 migrations for `retention|purge|archive|
anonym|legal_hold` returns four files, none of them clinical: `attachment_soft_remove`,
`specialties`, `pg_cron`, `reminders`. No table carries an age, retention or expiry column
for clinical data.

The only scheduled `DELETE` in the schema is the housekeeping precedent, and it is worth
copying deliberately rather than reinventing:

| Fact | Where |
|---|---|
| `public.cron_run_details_retention()` deletes `cron.job_run_details` rows older than **7 days**, leaving in-flight rows (`end_time IS NULL`) alone | `20260727000121_reminders.sql:670` |
| `pg_cron` is enabled by migration and three named jobs are scheduled (`wumi-appointment-reminders`, `wumi-provider-digest`, `wumi-cron-run-details-retention`) | `…0120`, `…0121:709-711` |
| `postgres` holds `DELETE` on `cron.job_run_details` — measured, not assumed | `…0120` header |

That function proves a scheduler and a destructive job are both available. It says nothing
about clinical periods.

Record classes that would each need their own answer: `encounters`, `observations`,
`diagnostic_reports`, `service_requests`, `medication_requests`, `medication_dispenses`,
`attachments` (+ the object bytes in the private `reports` bucket), `invoices`/`payments`,
`identity_verifications`, `pdpb_consents`, `notifications`, `outbox_entries`,
`authz.audit_log`.

Three facts constrain any answer:

1. **`authz.audit_log` is append-only by trigger** (`…0018`), holds `to_jsonb(OLD)` for
   every `DELETE`, and no app role can remove a row. Deleting a clinical row therefore does
   not delete the record of it — the payload survives in the log.
2. **`attachments` bytes are not in the database.** They live in the private `reports`
   bucket at `<patient_id>/…` (`…0053`); there is no SQL path that deletes a storage object.
3. **P-12 (G-48) will add an archive tier that moves old encounters without deleting them.**
   Retention must compose with that, or the program ships two jobs that fight.

Already possible today, and unaddressed by any policy: `public.observations` still carries
its `FOR DELETE` policy and `GRANT … DELETE` from `…0033` (no later migration drops them), so
a clinician with `observation.write` and chart access can hard-delete an observation through
PostgREST. The audit trigger records it; nothing prevents it.

## 3. Options

| | What it is | Cost | What it breaks | What it makes impossible |
|---|---|---|---|---|
| **A** | Do nothing; state "keep forever" as policy | 0 days | Nothing | Any minimisation claim; the eventual purge becomes a larger, riskier project |
| **B** | `retention_policies(record_class, retention_period interval NULL, action ∈ none/anonymise/delete, signed_by, signed_at, version)` + `api_retention_dry_run()` returning what a period *would* remove | 1 migration, 1 table, 1 RPC, 1 pgTAP file · ~2 days · storage nil · one scan per class per run, monthly, manual | Nothing — no destructive path exists | Nothing. But a policy row with a NULL period is a placeholder, not a rule, and must be labelled as one |
| **C** | B + an enabled nightly job that anonymises/deletes, honouring legal hold | +2–4 days, plus a restore rehearsal, plus alerting (G-53 does not exist), plus an out-of-band storage delete | Charts lose old encounters; a lab report cited by an invoice disappears from the record while the invoice stays (`invoices.patient_id` is `ON DELETE RESTRICT`); the `audit_log` copy remains, so the deletion is partial by construction | Un-deleting, absent a backup restore |
| **D** | Monthly partitions on `observations`/`encounters`, `DROP` by age | Heavy: every query touching those tables changes; cascade behaviour across partitions; duplicates what G-48 already wants | Per-patient selective removal (G-44's workflow) — you cannot drop one row's partition member cheaply | Cheap erasure of one patient |

## 4. Recommendation

**B now, with `action = 'none'` and `retention_period IS NULL` for every class.** Do not
enable C for any class until a period and a signatory exist for that class.

Reason: it converts "we have no retention policy" into a table with a named signatory per
row plus a number a lawyer can argue with, it costs two days, and it cannot destroy anything.
It also makes C a one-row change per class instead of a new project — and it produces the
dry-run output that is the only sane way to answer "what would a 10-year period actually
remove from this database".

What would change the recommendation:

- A signed period for one named class → enable C **for that class only**, behind the dry-run.
- A regulator or contract requiring deletion within N days of a *request* → the driver
  becomes G-44's request workflow, not age; C is then ordered by request, not by clock.
- Legal answering that clinical records may never be deleted → B's `action` vocabulary loses
  `delete` and the note becomes the permanent policy of record.

## 5. The test that would prove it

`wumi-health/supabase/tests/retention_policy_test.sql` — pgTAP, `plan(6)`:

1. `retention_policies` has exactly one row per class in the enumerated list, and
   `is_empty(select 1 from retention_policies where retention_period is not null)` — i.e.
   nothing is signed yet, so nothing is silently "decided" by a migration.
2. A `CHECK` refuses `action <> 'none'` while `retention_period IS NULL`
   (`throws_ok`, `retention_period_unsigned`) — an unsigned policy cannot become destructive.
3. `api_retention_dry_run()` on the seeded data returns a non-zero candidate count, and
   `is((select count(*) from public.observations), <before>)` after it — a dry run removes
   nothing.
4. The dry-run response carries, per class, `candidates`, `oldest_candidate_at` and the
   policy `version` — so the number is attributable to a policy row.
5. Applying a class whose period is NULL raises `retention_period_unsigned`.
6. A candidate belonging to a patient on legal hold is absent from the dry-run set. **This
   assertion is added by the G-50 package** and is named here so the two cannot ship
   inconsistently.

## 6. Sign-off

| Who | For what |
|---|---|
| **Legal counsel / Data Protection Lead** | Every period, every action, and the answer to "which authority applies" — `[PENDING LEGAL]` |
| **Founder & CEO** | Countersigns; owns the consequence of keeping data longer than a clinic expects |
| **Clinical governance (a named clinician)** | Any class where deletion would remove something a future treating clinician might need — `[PENDING LEGAL]` on whether that is permitted at all |

`[UNVERIFIED]`: whether any Pakistan data-protection instrument, sector regulator or facility
contract imposes a minimum or maximum clinical retention period. **No period in this note is
sourced; none may be invented.** `[PENDING LEGAL]`: the list of authorities that apply to a
clinic on this platform, and whether the platform or the facility is the retention controller
per class.

**The line to sign:** *"Build the retention policy table and dry run (option B) with every
period unsigned and every action `none`, and enable a destructive job for a record class only
after I have signed that class's period — yes / no."*
