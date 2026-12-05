# Disaster Recovery and Backup Verification

Doc ID: WUMI-OPS-002 · v1.0 · Status: **nothing has been rehearsed**. No RTO or
RPO is measured. This document defines what must be true, not what is.

## 1. Scenarios

| Scenario | Loss | Recovery path |
|---|---|---|
| Postgres container lost, volume intact | minutes of availability | restart, verify |
| Volume lost | everything since last backup | restore latest base + WAL |
| Accidental mass delete | rows deleted in a window | point-in-time recovery |
| Corrupt migration | schema damage | restore to pre-migration point |
| Region outage | availability | restore to another region `[PENDING]` |
| Key lost (`vault.secrets`) | **all ciphertext unreadable** | key backup, separately stored |

The key-loss row is the one that kills the company: a database backup without the
vault key restores into unreadable ciphertext.

## 2. Objectives (proposed, unmeasured)

| Objective | Target | Note |
|---|---|---|
| RPO clinical | ≤ 5 min | requires WAL/PITR, not nightly dumps |
| RPO billing | ≤ 5 min | same |
| RTO full restore | ≤ 4 h | includes verification |
| RTO single-table repair | ≤ 1 h | PITR to a scratch DB, then copy |
| Rehearsal | quarterly | recorded, timed |

## 3. Backup requirements

- **DR-01** Backups are encrypted, off-host, and versioned.
- **DR-02** The vault key is backed up **separately** from the database, under a
  different access control, or a restore is useless.
- **DR-03** Retention: at least 7 daily, 4 weekly, 3 monthly.
- **DR-04** A backup is not "verified" until restored and tested (§4).
- **DR-05** Restore access requires two people (`[PENDING]` — no such control
  exists).

## 4. Verification procedure (the only definition of "backup works")

```
1. restore the latest backup into a scratch database
2. apply no migrations — the backup must already be at head
3. run: npx supabase test db            → must be green
4. compare row counts: patients, encounters, observations,
   invoices, payments, rails_entries, authz.audit_log
5. decrypt one known PHI row to prove the key backup works
6. record: start time, end time, row counts, result, operator
```

Step 5 is the step everyone skips and the one that matters.

## 5. What exists today

| Item | State |
|---|---|
| Any backup schedule | none defined |
| Restore ever performed | no |
| Key backup | no |
| PITR enabled | `[PENDING]` — local stack only |
| Runbook script | none |
| Named DR owner | none |

## 6. Acceptance (not met)

1. A scheduled backup exists and has run for a week.
2. §4 performed once, timed, with the record committed.
3. Key restore verified independently.
4. RTO/RPO replaced by measurements.
5. A kill-switch exists to stop writes before a restore (G-52).

## 7. Measured 2026-11-11 (local stack only)

`wumi-health/scripts/rehearse_restore.sh` — dump → restore into a scratch database →
re-create secrets → verify counts and PHI decryptability.

| Measurement | Value |
|---|---|
| Database size / dump | 23 MB / 2.1 MB (custom format) |
| Dump | **1 s** |
| Restore | **3 s** (135 migrations' worth of schema + data) |
| Secret re-creation | < 1 s (3 secrets) |
| Verified | row counts match on 6 tables + `auth.users`; 4 ciphertexts decrypt |
| Result | **PASS**, repeatable |

Three findings the rehearsal produced, each a real defect in the old plan:

1. **Vault secrets are not in the dump.** `pg_restore` reports
   `permission denied for table secrets` and `vault.secrets` is empty, so every
   `*_cipher` value raises `phi_key_not_found` — the data is present and
   unreadable. A restore that does not separately capture and re-create the three
   secrets recovers the shape of the database and none of its PHI. On a hosted
   project this additionally needs the Vault root key, which is not in the
   database at all.
2. **`pg_cron` is pinned to the database named `postgres`.** Restoring into a
   differently named database silently loses every scheduled job (5 errors).
   A restore target must be a fresh instance whose database is named `postgres`.
3. **`log_min_messages` and inherited partition constraints** error harmlessly on
   restore; an operator must be told so they do not treat noise as corruption.

What this still does **not** prove: the provider's backup retention, PITR, a
hosted restore, or an RTO under real data volume. G-05 is closed for the
*procedure*, open for production.
