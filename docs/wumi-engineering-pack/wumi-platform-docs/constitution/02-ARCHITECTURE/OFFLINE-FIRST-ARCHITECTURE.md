# Offline-First Architecture

Doc ID: WUMI-ARCH-002 · v1.0 · Grounded in `lib/core/outbox/` (drift-backed
queue, replay service) and `public.outbox_entries` on the server.

## 1. The decision that shapes everything

**The outbox is not a general-purpose write queue.** Only four operations may
ever be queued, and the enqueue API throws for anything else:

| Op | Wire value | RPC |
|---|---|---|
| Patient identity edit | `identity_edit` | `api_save_patient_identity` |
| Consent grant | `consent_grant` | `api_grant_consent` |
| Consent revoke | `consent_revoke` | `api_revoke_consent` |
| Own medical-info edit | `medical_info_edit` | `api_add/update/delete_my_asserted_fact` |

These are safe because each is idempotent, single-step, and writes only the
caller's own rows (self-asserted facts are gated in the database, not in the
payload).

**Clinical writes are never queued offline.** An encounter, an order, a
dispense, or a payment is multi-step, high-stakes, and depends on server state
(allergy check, interaction check, stock, invoice balance). Queuing one would
mean replaying a decision made against stale state — the exact failure mode that
harms patients.

This is the single most important offline rule in Wumi and it is deliberate:

- **OFF-01** Adding an operation to `OutboxEligibleOp` requires an ADR proving it
  is idempotent, single-step, and safe against stale server state.
- **OFF-02** A clinical write attempted while offline is refused with a clear
  message and the input is preserved locally for the user to retry manually.
  It is never silently queued.
- **OFF-03** The eligible-op enum's wire values are stored data. Renaming one
  requires a migration of queued rows.

## 2. Local queue (client)

Drift table, one row per pending action:

`id` · `idempotency_key` (unique, client UUID) · `operation` · `eligible_op` ·
`payload` · `attempt_count` · `status` · `created_at` · `retry_at`

Status: `pending → replaying → done`, with `failed` as the dead-letter terminal
state and `retry_at` gating re-attempts.

- **OFF-04** The idempotency key is generated at enqueue time, not at replay
  time, so a replay after a crash is the same operation to the server.
- **OFF-05** Replay uses capped exponential backoff via `retry_at`, and a poison
  item under backoff must not block the rest of the queue (head-of-line blocking
  is explicitly prevented in `OutboxReplayService`).
- **OFF-06** `attempt_count` hitting the cap moves the row to `failed`. A failed
  row is surfaced to the user — it is never dropped.
- **OFF-07** Replay is triggered by app start and connectivity change, and a
  failure in either must not crash the app.

## 3. Server side

`public.outbox_entries` mirrors the client contract:
`idempotency_key` (unique) · `operation` · `payload` · `attempt_count` · `status`
(`pending | replaying | done | failed`) · `created_at`.

- **OFF-08** Every replayable RPC accepts an idempotency key and returns the
  original result for a duplicate key instead of applying twice.
- **OFF-09** A server-side entry reaching `failed` is a dead letter that requires
  a human, with the reason stored.

## 4. What is not built

| Missing | Consequence | Gap |
|---|---|---|
| Conflict detection on replay (two devices edited one fact) | last write wins today | G-12 |
| User-facing queue surface in the workstation | staff cannot see pending writes on the desk | G-12 |
| Tombstones for deletions across devices | a delete may not propagate | G-12 |
| Encrypted local database | device-theft exposure of queued payloads | **new gap G-26** |
| Offline read cache for the desk | workstation requires connectivity | accepted for now |

## 5. Read path

Offline reads are a separate concern from offline writes and are handled by the
app's local cache, never by the outbox. **OFF-10** A cached clinical read must be
visibly marked as cached with its timestamp; a clinician must never mistake a
stale result for a live one.

## 6. Acceptance for any future offline feature

1. The operation is on the eligible list with an ADR.
2. A duplicate replay produces one server row, proven by pgTAP.
3. A crash between enqueue and send replays exactly once.
4. A poison item does not block the queue.
5. The user can see, retry, and delete a failed item.
6. Queued payloads are encrypted at rest on the device.
