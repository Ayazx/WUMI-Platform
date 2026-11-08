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
