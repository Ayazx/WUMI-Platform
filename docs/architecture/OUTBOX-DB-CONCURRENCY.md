# Outbox DB concurrency: version fields, atomicity and races

Doc ID: WUMI-ARCH-00Y · MILESTONE 003 · P-05 / G-27 · Written 2026-11-17.
Scope: `wumi-health/supabase/migrations/…0175`, `…0187`, `…0020`, `…0018`,
`…0024`, `…0051`, and the replay client `lib/core/outbox/outbox_provider.dart`.
Companion to `OFFLINE-CONFLICTS.md` and ADR-0017. This page owns only the
database-level concurrency question: what moves the token, whether the move is
atomic, what the audit does, and which races remain.

---

## 1. Bottom line

| Question | Answer | Evidence |
|---|---|---|
| Does `…0187` make the token move for all five eligible ops? | Yes — measured 11/11 in `supabase/tests/outbox_version_bump_test.sql`. | `npx supabase db reset` → `npx supabase test db`: 88 files / 1577 assertions PASS. |
| Is each bump atomic with the business write? | Yes. | Forced-failure probe below: child fact row 0, patient version unchanged. |
| Is the resulting audit append-only? | Yes. | `audit_log_no_mutate`/`audit_log_no_truncate` + measured `audit_log is append-only`. |
| Is two-device conflict detection closed? | **No.** | R1 (guard/target split) and R2 (same-batch self-conflict) remain; plus client capture and cold-start baseline are other teams' work. |
| Minimal migration from this review? | **None.** | Section 6 explains why the two candidate DB-only patches do not close R1. |

## 2. Version fields — who actually changes what

`authz.outbox_current_version(jsonb)` (`…0175:35-60`) has ONE token for every
eligible op: `(extract(epoch from patients.updated_at) * 1000000)::bigint`. It
resolves the patient from `p_patient_id` in the payload, else the caller's own
patient row. It is `STABLE`, `SECURITY DEFINER`, and takes **no row lock**.

| Writer | Column it changes | Moves the outbox token? |
|---|---|---|
| `api_save_patient_identity` (`…0039:99` etc.) | `patients.updated_at` | Yes, already did before `…0187`. |
| `api_set_record_sharing_posture` (`…0065:379`) | `patients.updated_at` | Yes. |
| `api_grant_consent` / `api_revoke_consent` / `api_add/update/delete_my_asserted_fact` (`…0187`) | `patients.updated_at` | Yes — this is the new behaviour. |
| `public.consents` (`…0024`) | no `updated_at` column at all | No. |
| `allergy_intolerances` / `conditions` (`…0051:371/377`) | their own `updated_at` | No — the token never reads those rows. |

Consequence: the token is a **patient-wide revision stamp**, not a per-record
version. Any patient write that bumps it invalidates every other offline
baseline for that patient. That is conservative (no silent overwrite) but it
also means a grant can conflict an unrelated queued fact edit.

## 3. Atomicity of the `…0187` bumps — PROVEN

Each RPC is one SQL statement. Inside it, the child-table write, the
`patients.updated_at = now()` UPDATE and the `patients_audit` AFTER trigger all
execute in the same implicit transaction. There is no `COMMIT`, no exception
handler and no `autonomous` path in any of the five redefined functions, so an
error anywhere rolls the whole statement back. Signatures, refusals and grants
are unchanged; the migration is `CREATE OR REPLACE` and was re-run clean against
the local stack (`psql -v ON_ERROR_STOP=1 -f …0187…`, exit 0).

Measured probe (local stack at head `20261117000187`, all inside one `BEGIN …
ROLLBACK`; probe script was not committed):

```
AUDIT_PATIENT_UPDATES|1
AUDIT_CONSENT_INSERTS|1
NOTICE:  AUDIT_MUTATION_BLOCKED: audit_log is append-only
ERROR:   forced_bump_failure      -- BEFORE UPDATE trigger on patients, probe-only
FACT_ROWS_AFTER_FAILED_BUMP|0
PATIENT_VERSION_AFTER_ROLLBACK|2026-11-17 08:45:27.8841+00   -- unchanged
```

The forced failure was injected on the `patients` UPDATE of
`api_add_my_asserted_fact`. The fact row did not survive and the patient version
did not advance: the bump is not a best-effort afterthought.

## 4. Append-only audit — PROVEN

`patients_audit` is `AFTER INSERT OR UPDATE OR DELETE ON public.patients`
(`…0020:88-89`) and calls `authz.audit_row()` (`…0018:58-75`), which inserts one
`authz.audit_log` row with actor and old/new row images. Therefore every `…0187`
bump produces exactly one audited patient UPDATE in the same transaction — the
probe measured `AUDIT_PATIENT_UPDATES|1`.

`audit_log` is protected twice (`…0018`): row-level `audit_log_no_mutate` on
UPDATE/DELETE and statement-level `audit_log_no_truncate` on TRUNCATE, both
calling `authz.audit_block()` which raises `P0001 audit_log is append-only`. The
probe's forged UPDATE was blocked. No client has SELECT on the table either
(RLS with no policy + REVOKE), so the audit trail cannot be rewritten from the
app surface.

Note, not a new defect: `to_jsonb(NEW)` stores the whole `patients` row in
`new_data`. That was already true for identity/posture writes; the extra rows
created by `…0187` carry the same shape. `patients` holds no `*_cipher` column;
`fhir_extensions` carries the non-PHI emergency-contact label.

## 5. Races and failure modes

| ID | Scenario | Status | Evidence / impact |
|---|---|---|---|
| R1 | **Guard/target split.** The replay client calls `api_replay_outbox_write` (own transaction) and only afterwards calls the target RPC (second transaction) — `outbox_provider.dart:76` and `:101`. Two replays with different keys can both read the same current token before either target RPC bumps it, and both will be accepted. | **OPEN — the real remaining race.** | `…0175:143-146` reads `v_current` with no patient lock; `…0175:124-127` locks only an already-existing row with the SAME idempotency key. Two different keys do not serialise. Window is small but real; a stale write can win last-write-wins inside it. |
| R2 | **Same-device batch self-conflict.** Two entries queued with the same baseline T0: entry 1 applies and bumps to T1; entry 2's guard now sees T1 ≠ T0 and dead-letters a write the same device intended. | **OPEN.** | Preserved, never silently lost, but a spurious conflict. `…0187` makes this deterministic, not probabilistic. The client's `already_recorded` shortcut (`outbox_provider.dart:93-98`) covers replayed keys, not distinct keys in one batch. |
| R3 | **Same-transaction token collision.** `now()` is transaction-start time, so two bumps to the same patient inside one transaction share a token. | **ACCEPTED / documented.** | ADR-0017. Each eligible RPC does one patient-scoped write today, so not reachable through current callers. |
| R4 | **Concurrent target RPCs.** Two `patients` UPDATEs serialise on the row; tokens come from different transaction starts. | **Benign.** | Microsecond collision across two transaction starts is theoretical; row locking prevents lost audit rows. |
| R5 | **Idempotent re-grant bumps the token.** `api_grant_consent`'s `ON CONFLICT DO UPDATE` now touches `patients.updated_at` even when nothing changed. | **MINOR / by design.** | Matches the existing `expires_at`/`granted_by` re-touch; it can invalidate another queued baseline. No data loss. |
| R6 | **No baseline (`baseVersion = 0`).** `…0175:78-80` records the write without a check. | **OPEN, other lane.** | Flutter capture sites and cold-start persistence (blocker B). G-27 stays UNPROVEN end to end until closed. |

## 6. Minimal migration decision — none produced

Two DB-only patches were considered and rejected:

1. **`SELECT … FOR UPDATE` on the patient row inside `api_replay_outbox_write`.**
   It would serialise two guards, but the lock ends when the guard transaction
   commits — before the client calls the target RPC. The second guard would
   still see the un-bumped T0 and accept. It adds contention without closing R1.
2. **Unique index on `(patient_id, base_version)` in `outbox_entries`.**
   It would reject the second guard at the same baseline, but two legitimate
   writes from one device can share a baseline (R2). It would turn a spurious
   conflict into a fabricated one and would need a deletion/backfill strategy.

R1 needs the guard's verdict and the target RPC's write in ONE transaction —
that changes the replay contract (`api_replay_outbox_write` would have to apply
the target RPC itself) and therefore belongs to a joint DB + client milestone,
not a silent migration. R2 needs client-side rebasing after a successful write
or a server-side batch protocol. This review therefore produces **no migration**
and no change to the `…0187` functions.

## 7. How to reproduce the measurements

```
cd wumi-health
npx supabase db reset                 # head 20261117000187
npx supabase test db                  # 88 files / 1577 assertions PASS;
                                      # outbox_version_bump_test.sql 11/11 ok
psql "$LOCAL_DB_URL" -At -f /tmp/wumi_concurrency_probe.sql   # section 3 output;
                                      # transaction rolled back, no state left
```

The probe is intentionally not in `supabase/tests/`: its forced-failure trigger
is a diagnostic instrument, not a product invariant. The product invariant is
`outbox_version_bump_test.sql`.

## 8. Open items and dependencies

- R1 / R2 need a design decision from 01-chief and implementation with
  03-backend (replay client). No DB code is written here.
- R6 (blocker B + Flutter capture) remains outside this lane.
- 09-qa independent review of migration `…0187` (request `b98df115`) had not
  returned when this document was written.
- The assigned `wumi-health` worktree is based on `75c8592` (pre-`…0187`);
  `…0187` itself is committed on `main` at `c25efa5`. Measurements were taken
  against the local stack with head `…0187`, not against that worktree. No
  migration or test file was created in either worktree by this review.

## MASTER-006 update — R1 status (2026-11-18)

R1 is **substantially reduced, not fully closed**. The guard transaction (T1) and target transaction
(T2) remain separate. The six eligible target RPCs now take `p_base_version` and perform a
compare-and-set on `patients.updated_at` in the same transaction as the business write
(migrations …0191/…0192); an interleaved device fails with `outbox_conflict` and its whole write rolls
back. The unguarded old overloads were dropped (…0193) so a mixed-version caller cannot bypass CAS,
and the device persists the last known token so a process restart does not silently send 0.

Residual, stated: a device that has **never** synced has no baseline (`0`), and the guard skips its
check for `0`. Such a write still uses last-write-wins. The client baseline is an optimistic-concurrency
token, not an authorization token; a buggy or hostile client can always suppress detection on its own
record. `r1_compare_and_set_test.sql` proves the CAS path with two distinct guard acceptances and one
stale apply; real-device and joined Supabase+Dart validation remain `[UNPROVEN]`.
