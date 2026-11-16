# Offline payload encryption and conflict handling

Doc ID: WUMI-ARCH-00X · P-05 · G-12 / G-26 / G-27 · Written 2026-11-17.
Companion to `02-ARCHITECTURE/OFFLINE-FIRST-ARCHITECTURE.md`, which states the
eligible-op whitelist and the "clinical writes are never queued" rule. This page
owns only what P-05 added.

---

## ADR-P05-01 — Encrypt queued payloads with a keystore-held AES-GCM key, not SQLCipher

**Status:** accepted.
**Context:** the drift outbox stored its JSON payload as plaintext in a SQLite
file on the handset. A stolen or backed-up phone exposed whatever a patient had
queued (identity edits, consent grants, self-asserted facts). Two ways to fix it
were on the table: replace drift's engine with SQLCipher, or keep drift and
encrypt the payload value with a key held in the platform keystore. The choice
had to be *measured*, not assumed.

**What was measured (2026-11-17, in `wumi-health/`):**

| Probe | Command | Result |
|---|---|---|
| SQLCipher present as a dependency? | `grep -rin sqlcipher pubspec.yaml pubspec.lock lib/` | **no matches** — SQLCipher is not declared, not locked, and not referenced by any source file. Adding it would mean a new native dependency, a new drift executor, and a migration of every local DB. |
| Platform keystore available? | `grep -nE 'flutter_secure_storage\|cryptography\|cryptography_flutter' pubspec.yaml` and `pubspec.lock` | `flutter_secure_storage 10.3.1`, `cryptography 2.9.0`, `cryptography_flutter 2.3.4` are declared and locked. |
| Is there already a keystore-backed AES key in the app? | read `lib/core/crypto/column_cipher.dart` and `lib/core/auth/secure_local_storage.dart` | Yes. `ColumnCipher` generates a 256-bit AES key once, stores it through `FlutterSecureStorage` (Android Keystore / iOS Keychain), and already does AES-GCM with `nonce ‖ ciphertext ‖ MAC` plus an injectable key for tests. The Supabase session uses the same keystore path. |

**[UNVERIFIED]** Whether the platform key is *hardware-backed* on any given
device cannot be measured in this environment — there is no device or platform
channel here. The code routes the key through `FlutterSecureStorage`; the
hardware-backed property belongs to the device/OS and is asserted by the
platform, not by us. No claim about hardware backing is made.

**Decision:** keep drift; encrypt the `payload` column at the `enqueue()` boundary
with `ColumnCipher.encrypt` (AES-GCM-256), and decrypt only inside the replay
callback. The key is the existing keystore-held app key — no new dependency, no
schema column, no engine change. The Dart test opens a real on-disk SQLite file,
closes it, and asserts that the raw bytes contain neither the patient name nor
the plaintext JSON fragment, then reopens it and decrypts the original edit.

**Rejected:** SQLCipher — not present, and it would replace the storage engine
for a problem solved by encrypting one value. A locally-generated key in
`SharedPreferences` — that is plaintext-at-rest, the exact defect being fixed.

**Consequences:** ciphertext is opaque to any reader that does not hold the key,
so a widget can never accidentally render a queued payload; only the replay path
calls `decryptPayload`. Logout's existing `deleteAll()` makes the queue
unreadable along with the session (unchanged behaviour). AES-GCM authenticates
the ciphertext: a wrong key or a tampered row fails decryption instead of
yielding garbage.
**Reverse if:** a full-database encryption requirement appears (e.g. a regulator
requires the drift metadata and WAL to be encrypted too) — then evaluate
SQLCipher as an engine replacement with its own ADR.

---

## ADR-P05-02 — Conflict detection is a database guard; the client only renders the verdict

**Status:** accepted.
**Context:** replay was last-write-wins. Two devices editing one patient offline
silently overwrote each other, and a client-side check would be a rule that only
honest clients follow.

**Decision:** every queued write carries `base_version` — the version of the
patient row the device based its edit on — folded into the *same encrypted
envelope* as the payload, so it cannot be edited independently. Replay calls
`public.api_replay_outbox_write(...)`, which recomputes the current token in
`authz.outbox_current_version(jsonb)` and compares with
`authz.assert_outbox_base_version(base, current)`. A stale baseline raises
`P0001 outbox_conflict` at the guard; the writing RPC returns a
`status = 'outbox_conflict'` verdict and persists a `failed` row with
`failure_reason = 'outbox_conflict'` — because a `RAISE` in the same transaction
would roll back the very row that preserves the write for a human. The client
keeps the local entry in a terminal `conflict` state, visible in the dead-letter
view with a sentence plus the code (API-03). The target RPC is called only after
the guard returns `accepted`.

The idempotency contract is unchanged: the same key at the same baseline returns
`already_recorded` and creates no second server row (OFF-08).

**Rejected:** putting the version comparison in Dart — two clients would then be
two rule owners. Rewriting all four eligible target RPCs to take a version —
large blast radius across lanes; the guard is the single choke point every replay
passes through.

**Consequences:** `outbox_entries` now carries `user_id`, `organization_id`,
`base_version`, `failure_reason`; `api_get_outbox_status()` is the only read path
and returns the caller's rows only, with no payload column and no patient
identifier. A conflict is never auto-retried; a human must retry or discard.

**Known limit, stated not hidden:** current Flutter call sites pass
`baseVersion = 0` ("no baseline captured"). `authz.assert_outbox_base_version`
treats `<= 0` as unversioned and records the write *without* a conflict check.
The guard is fully proven by pgTAP with a real token; capturing the true row
version at each of the four call sites is the remaining wiring step. End-to-end
device-to-device conflict detection is therefore **[UNPROVEN]** until that
happens. See `UNPROVEN` in the P-05 report.

---

## The rule table

| Situation | Rule owner | Result |
|---|---|---|
| A write is queued while offline | device | payload + `_base_version` encrypted with keystore-held AES-GCM before hitting SQLite |
| Two devices replay one patient edit | database (`assert_outbox_base_version`) | stale baseline → `outbox_conflict`; newest row wins, losing write is NOT applied |
| Same idempotency key replayed | database (`api_replay_outbox_write`) | `already_recorded`, no second row |
| Replay is refused | device (`markConflict`) | entry kept as terminal `conflict`, not auto-retried, original encrypted edit intact |
| Staff opens the queue desk | database (`api_get_outbox_status`) | only rows with the caller's `user_id`, and only while their facility membership is current; no payload column |
| A row is dead-lettered | device (dead-letter view) | visible with a sentence naming `outbox_conflict`; Retry / Discard are human actions |
| Clinical or money write attempted offline | device (eligible-op whitelist) | refused before enqueue — unchanged from OFFLINE-FIRST-ARCHITECTURE §1 |

"Refusal codes are API contract": `outbox_conflict` is a stable `P0001` message;
the UI renders a sentence plus the code, never the bare code.

## How to see it working

1. `npx supabase db reset` from `wumi-health/`.
2. `npx supabase test db` — `outbox_status_test.sql` shows that user A sees only
   their two rows; `outbox_conflict_test.sql` shows a stale baseline raising
   `outbox_conflict`, the refused row preserved as `failed/outbox_conflict`, and
   a fresh baseline accepted.
3. In the app, queue an identity edit while offline, force-stop and relaunch: the
   SQLite file contains no readable patient name, and the edit still replays.

## Evidence

- Migrations: `20261117000174_outbox_scoping.sql`,
  `20261117000175_outbox_conflict.sql`.
- pgTAP: `outbox_status_test.sql` (9 assertions), `outbox_conflict_test.sql`
  (10 assertions).
- Dart: `test/core/outbox_conflict_test.dart` (3 tests).
- No encryption status is claimed without a test name next to it.
