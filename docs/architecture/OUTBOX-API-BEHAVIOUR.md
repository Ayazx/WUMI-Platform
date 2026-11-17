# Outbox API behaviour — server sync semantics (Milestone 003)

Read-only verification. No product code was changed for this document. Evidence paths point to
`wumi-health/supabase/migrations/…0175` (token, guard, replay verdicts), `…0187` (version bumps,
file on `main` in team 04's lane), the replay/no-op fix in `main` commit `c25efa5`, and named tests.
Every claim below is backed by a named test or a direct observation; gaps are marked UNPROVEN.

## 1. The version token

- `authz.outbox_current_version(p_payload jsonb)` returns `(extract(epoch from patients.updated_at) * 1000000)::bigint` for the patient named in `p_patient_id`, falling back to the caller's own `patients` row. NULL when no such row exists. `SECURITY DEFINER`, `search_path = ''`, executable by `authenticated` (…0175).
- The client's `DateTime.microsecondsSinceEpoch` must equal that token. Named proof: `test/core/outbox_conflict_test.dart`, test `Dart microseconds equal the SQL outbox_current_version token` — fixed instant `2026-11-17T00:14:13.123456Z` → `1794874453123456` in both.
- Warm capture sites fold the token into the encrypted envelope as `_base_version`; demos/debug intentionally stay at `0`. Named proof: same file, test `all five warm capture sites fold a non-zero _base_version`.

## 2. Replay protocol and verdicts

Client reads the encrypted row, removes `_base_version`, then calls
`api_replay_outbox_write(p_idempotency_key, p_operation, p_payload, p_base_version, p_organization_id)`.
Verdict semantics (…0175):

| Verdict | Meaning | Client action |
|---|---|---|
| `accepted` | New key recorded as `pending`; target write may proceed | call the target RPC once |
| `already_recorded` | Same key **at the same baseline** was already recorded; no second server row | **terminal success — do not call the target RPC again** |
| `outbox_conflict` | Same key with a different baseline, or a stale baseline; refused row kept as `failed` with `failure_reason='outbox_conflict'` | preserve for human review (`markConflict`), never auto-retry |

Named proofs: `supabase/tests/outbox_conflict_test.sql` assertions (4) stale replay verdict, (5) preserved dead letter, (6) caller stamp, (8) current version accepted, (9) same key/same baseline replays once, (10) no duplicate server row.

**Replay/no-op fix.** The client previously treated `already_recorded` like any non-conflict verdict and re-called the target RPC. Because the eligible target RPCs bump `patients.updated_at` (§3), that manufactured a conflict for the next queued write in the same batch. `main` commit `c25efa5` adds the terminal-success branch in `lib/core/outbox/outbox_provider.dart` (QA-002 F1). That Dart branch has **no named test** in this lane — UNPROVEN; the server-side idempotency half is proven by assertions (9)–(10).

## 3. What moves the token

…0187 redefines the five eligible target writes so that a successful write bumps `patients.updated_at`:
`api_grant_consent`, `api_revoke_consent`, `api_add_my_asserted_fact`, `api_update_my_asserted_fact`, `api_delete_my_asserted_fact`.
`api_save_patient_identity` and `api_set_record_sharing_posture` already bumped it before …0187. The token definition is unchanged, so queued baselines remain valid.

Named proof: `supabase/tests/outbox_version_bump_test.sql`, 12/12 — assertions (3), (5), (7), (9), (11) each show the token changing after the corresponding write; (12) confirms `api_revoke_consent` kept its restored `staff_state_change` rate-limit charge after the redefinition.

Observed locally (one rolled-back transaction, token test + guard test): `1..12` all ok, `1..10` all ok. Delta-only proof — not the DB-20 clean-reset gate owned by 04-database / 09-qa.

## 4. Stale-write overwrite paths

| Path | Behaviour | Evidence / status |
|---|---|---|
| `base_version <= 0` or NULL | `authz.assert_outbox_base_version` returns immediately: the write is recorded **without a conflict check**. Demos and the debug seed intentionally use 0; any client that forgets to capture the token silently rejoins this unchecked path. | Code in …0175; named guard tests (2)–(3) exercise only a real baseline. No test asserts the unchecked path cannot overwrite — it is deliberately allowed. |
| Client calls the target RPC directly, skipping `api_replay_outbox_write` | The hard-stop assertion is **only invoked inside the guard RPC**; none of the five target RPCs calls `authz.assert_outbox_base_version`. A client that bypasses the guard can write with a stale view. | `grep`: sole call site is …0175 line 146. Test (3) proves the assert function refuses; it does **not** prove a target RPC refuses. UNPROVEN end to end — this is the real overwrite path. |
| Two writes to the same patient inside one transaction | `now()` is transaction-start time, so both writes share one token; a baseline captured between them would not distinguish them. …0187 records this caveat (each eligible RPC performs one write, so it does not arise in the current call path). | …0187 header comment; no named test. |
| A target write that does not bump `patients.updated_at` | Two devices can queue against the same token and the guard cannot detect the stale one. …0187 closes this for the five known eligible ops; any new eligible op must bump the same row. | `outbox_version_bump_test.sql` (3)–(11). |
| Replaying `already_recorded` by re-calling the target | Manufactures a bump and a conflict for the next queued item. Fixed client-side in `main` `c25efa5`; not proven by a Dart test here. | Server idempotency: `outbox_conflict_test.sql` (9)–(10). Client fix: UNPROVEN. |

## 5. Visibility and refusals

- `api_get_outbox_status()` returns only the caller's rows and hides rows whose facility membership has lapsed; no payload is returned. Named proof: `supabase/tests/outbox_status_test.sql` (9 assertions, including (5), (6), (9)).
- Replay requires `auth.uid()`; no identity → `not_authenticated` (P0001). Conflict is a verdict, not a RAISE, so preserving the dead-letter row is not rolled back.
- `api_replay_outbox_write` stamps `user_id` and `organization_id` from the caller/org argument; the row is tenant-scoped (…0174/…0175).
- The refused write is kept, not applied: `status='failed'`, `failure_reason='outbox_conflict'`, and it is visible in `api_get_outbox_status`. Human retry/discard is the only exit.

## 6. What is not claimed

- No live two-device conflict was observed; no device was available.
- No full clean-reset DB-20 gate was run here; both pgTAP runs were inside one rolled-back transaction.
- `…0187` is on team 04's lane and is not present as a file in the 03-backend worktree; it was read from `main` read-only and applied only inside the rolled-back verification transaction.
- Nothing in this document changes ADR-0016 or adds a dashboard read model; Milestone 003 excludes Phase 2.
