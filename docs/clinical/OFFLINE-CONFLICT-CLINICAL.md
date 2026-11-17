# Offline conflict — clinical review

**Doc owner:** 07-clinical · **Milestone:** 003 (device-side `baseVersion` capture + two-device offline conflict closure)
**Date:** 2026-11-17 · **Repo:** `Ayazx/WUMI-Platform`, worktree branch `hive/07-clinical`
**Status:** clinical review document only — no code, no SQL, no migration, no push.

## 0. Scope, method, honesty

Question put to this team: *can conflict resolution silently overwrite a patient
record, what happens when two clinicians edit one record, and which scenarios
require a human rather than an automatic winner?*

Everything below is derived from rules that already exist. **No clinical
doctrine is invented.** Each rule is named with its source doc and ID. Where
the repository does not contain evidence, the statement is marked
`[UNVERIFIED]` rather than asserted. Status labels follow the same convention
as `DASHBOARD-WORKFLOWS.md`: **implemented** = named test or measured
observation; **partial** = substrate exists but a wiring/decision remains;
**planned** = specified, no serving path.

Sources of clinical rule (never rewritten here):

- `docs/constitution/02-ARCHITECTURE/OFFLINE-FIRST-ARCHITECTURE.md` — **OFF-01…OFF-10**
- `docs/constitution/05-HEALTHCARE/HEALTHCARE-DOMAIN-MODEL.md` — **HC-01…HC-10**
- `docs/constitution/05-HEALTHCARE/CLINICAL-DATA-INTEGRITY.md` — integrity guarantees 1–7, **DI-01…DI-08**
- `docs/constitution/05-HEALTHCARE/CLINICAL-SAFETY.md` — hazards **H-01…H-10**, **CS-01…CS-06**
- `docs/constitution/05-HEALTHCARE/PATIENT-IDENTITY.md` — **ID-01…ID-13**, §6 consent at read
- `docs/architecture/OFFLINE-CONFLICTS.md` — accepted ADR-P05-01 / ADR-P05-02 (the rule table)
- `docs/constitution/13-ROADMAP/ARCHITECTURAL-GAPS.md` §14 — G-12, G-26, G-27, G-65
- `docs/operations/HOW-TO-SEE.md` (P-05), `docs/constitution/09-QUALITY-ASSURANCE/CLINICAL-TESTING.md` (scenario 17)

Status evidence read but not executed here: `wumi-health/supabase/tests/{outbox_conflict_test.sql,outbox_version_bump_test.sql,encounter_conflict_test.sql,outbox_status_test.sql}`, `wumi-health/test/core/outbox_conflict_test.dart`, migration `20261117000187_outbox_version_bump.sql`, `wumi-health/lib/core/outbox/{outbox_provider.dart,outbox_database.dart}`, and `apps/hospital-web/src/app/outbox/page.tsx`. The version-bump migration, its pgTAP file and the `/outbox` desk are only in the integrated main working tree, not on this older `hive/07-clinical` branch; they were read there read-only. Nothing outside this worktree was modified.

`ADR-0017` is referenced in the migration comment as the record of the
`now()`-is-transaction-start caveat; the file itself was not present in this
worktree, so its contents are **[UNVERIFIED]** here.

---

## 1. The rule boundary that decides the whole question

**OFF-01 / OFF-02 (`OFFLINE-FIRST-ARCHITECTURE.md` §1):** the outbox is not a
general write queue. Only four operations may be queued — `identity_edit`,
`consent_grant`, `consent_revoke`, `medical_info_edit` — each idempotent,
single-step, and writing only the caller's own rows. **Clinical writes are
never queued**: an encounter, an order, a dispense or a payment is multi-step
and depends on server state (allergy check, interaction check, stock, invoice
balance). The doc gives the clinical reason directly: replaying a decision
made against stale state is "the exact failure mode that harms patients".
A clinical write offered while offline is refused and the input is preserved
for a manual retry, never silently queued.

**Consequence for this review:** there is no path by which an offline replay
can silently overwrite an encounter, a result, a prescription or a dispense.
That path is prohibited by the existing doctrine before any version guard is
considered. The guard protects the four *non-clinical* ops (which still change
a patient's record: consent posture and self-asserted facts).

**ADR-P05-02 (`OFFLINE-CONFLICTS.md` §ADR-P05-02):** the database owns the
conflict rule. `base_version` travels inside the same encrypted envelope as the
payload; `api_replay_outbox_write` calls `authz.assert_outbox_base_version`;
a stale baseline returns `outbox_conflict` and persists a `failed/outbox_conflict`
row. The client only renders the verdict (`markConflict`), keeps the encrypted
edit, and never auto-retries. A `RAISE` would roll back the very row preserved
for the human — hence the verdict pattern.

**HC-01 (`HEALTHCARE-DOMAIN-MODEL.md` §3):** a signed clinical fact is never
rewritten; corrections are addenda. **DI-05:** a correction is a new row with
a reason; deletion of a clinical fact is not a supported operation. No conflict
resolution may introduce an in-place rewrite of signed content.

**DI-01 / HC-07:** an act records when it happened, not when it synced; offline
writes carry device time and received time. `CLINICAL-TESTING.md` scenario 10
(device vs received time) is still ❌; there is no named test proving this in
the outbox path. **[UNVERIFIED]**

---

## 2. Can a conflict silently overwrite a patient record?

| Path | What can collide | Control that exists | Status | Residual clinical risk |
|---|---|---|---|---|
| Enqueue a clinical write offline | Encounter / order / dispense / payment | `OFF-01`, `OFF-02`: not eligible; enqueue throws; input preserved for manual retry | implemented (enum + doc) | None from replay — the write never enters the queue. **[UNVERIFIED]** that every current screen honours the refusal message. |
| Two devices replay one *eligible* edit of the same patient | Identity edit, consent grant/revoke, self-asserted fact | DB guard `assert_outbox_base_version`; token from `patients.updated_at` (`outbox_conflict_test.sql`, 10 assertions); refusal preserved as `failed/outbox_conflict`, user-stamped; idempotent re-replay returns `already_recorded` | partial | Device call sites pass `baseVersion = 0` (no baseline). The guard treats `<= 0` as unversioned and records the write without a conflict check. **Two-device conflict is not detected end to end today** (G-27 PARTIAL, `ARCHITECTURAL-GAPS.md` §14). `[UNVERIFIED]` on a real handset. |
| All eligible RPCs move the token | Consent/fact writes did not change `patients.updated_at`, so the guard had nothing to compare | Migration `…0187` bumps the token in all five eligible RPCs; `outbox_version_bump_test.sql` (12 assertions) proves a changed token for each, and that `api_revoke_consent` keeps its rate limit | partial by milestone | Caveat recorded in migration: `now()` is transaction-start time, so two writes in one transaction share a token. Each RPC performs one write. Real two-device proof awaits device capture. **[UNVERIFIED]** ADR-0017 text. |
| Two clinicians save one *encounter* | Narrative text on the same draft | `G-65` CLOSED: `api_save_encounter` takes `p_expected_updated_at`; a stale version raises `encounter_conflict` and the losing write leaves no trace (`encounter_conflict_test.sql`, 4 assertions; two-session Playwright) | implemented on workstation | The Flutter app does not send the version, so it keeps last-write-wins (`ARCHITECTURAL-GAPS.md` line 109). Whether two clinicians actually edit the same encounter from phones is **[UNVERIFIED]** — no observed workflow, no named user session. |
| Signed note or addendum | Competing corrections | `HC-01`, `DI-05`: corrections append; original never rewritten | implemented | Both addenda survive as separate rows. Which one is clinically correct is **not** decidable by software. **[UNVERIFIED]** who reviews them — no named clinical reviewer (G-63/G-68). |
| Result or dispense replayed from a phone | Stale safety decision | `OFF-01`/`OFF-02` prohibit queueing; server re-checks allergy/interaction at the act (`CLINICAL-SAFETY.md` §3 prescribing/dispensing) | implemented at server | Unchanged residual from that safety case: an unrecorded allergy is not protected by software. Mitigation is workflow (ask, then record), not a conflict feature. |
| Cached clinical read | Stale result mistaken for live | `OFF-10`: a cached clinical read must be visibly marked with its timestamp | rule in force; implementation **[UNVERIFIED]** | No named test or observation in this repository proves the marker on a device. Do not claim it. |
| Wrong patient association during replay | Payload names one patient, actor can see another | `HC-05`: every write taking a patient id re-checks visibility; `ID-04` masked identifiers; `CLINICAL-SAFETY.md` **H-01** control is partial | implemented in RPCs | A conflict-resolution UI must never add a shortcut around `has_patient_access`. There is no evidence of one; adding one would be a new hazard. |

**Answer to the first question:** after the four eligible ops, no. The existing
doctrine prevents clinical writes from entering the replay path at all, the
database owns the version verdict for what does enter, and a refused write is
preserved rather than overwritten. The live defect is *detection*, not
overwrite: with `baseVersion = 0` the guard cannot see a conflict, so two
devices can both be accepted. That is a patient-record integrity risk for
**consent posture and self-asserted facts**, not for clinical notes.

---

## 3. Behaviour for two clinicians editing one record

These are consequences of the rules in §1, not new rules.

### 3.1 Same open encounter, two clinicians, both online

1. Both read the encounter. `api_list_patient_encounters` now returns the
   version it read (G-65).
2. A saves with her version. The database updates the row and its version.
3. B saves with the version she read. The `UPDATE` matches no row and
   `encounter_conflict` is raised (`P0001`). The workstation renders the named
   sentence from `apps/hospital-web/src/lib/errors.ts` line 23: *"A colleague
   saved this encounter while you were writing. Reload to see their note —
   your text has not been saved."*
4. B's text is **not** written, merged or appended automatically. B must
   reload, read A's note, and enter her own contribution again as a new act.
   If the two accounts genuinely disagree, the later act is an addendum with a
   reason (`HC-01`, `DI-05`) — not an overwrite of A's note.

This is fail-closed for the record: the second writer loses text, not clinical
history. `[UNVERIFIED]` whether losing typed text mid-encounter is acceptable
in practice — that needs a usability session with clinicians, which the
repository does not contain.

### 3.2 Same encounter, one clinician offline

A clinical write attempted offline is refused before enqueue (`OFF-02`), with
the input preserved locally for a manual retry. On reconnect, the clinician
re-enters the act against the current chart; the server performs its own
checks. There is no automatic replay of a clinical decision. `[UNVERIFIED]`
that every current screen displays this refusal as a sentence.

### 3.3 Encounter already signed

No rewrite is possible (`HC-01`). Both clinicians contribute addenda; each is
a new attributed row. Conflict resolution is not a merge — it is clinical
review of two statements in order. No named reviewer exists (G-63/G-68), so
who performs that review is **[UNVERIFIED]**, not assumed.

### 3.4 Patient-held record edits from two devices (eligible ops)

The database compares baseline to current token. The stale replay is refused
with `outbox_conflict`, the encrypted edit is kept in a terminal `conflict`
state, and the device dead-letter view shows it with a sentence plus the code.
The dead-letter test proves a conflict row is not auto-retried, is visible,
and can be retried only by an explicit human action (`outbox_conflict_test.dart`,
3 tests). No client-side baseline comparison is permitted (`ADR-P05-02`).

The staff desk at `/outbox` is **not** an adjudication surface:
`api_get_outbox_status()` returns only the caller's rows, with no payload and
no patient identifier, and the page explicitly says "this desk cannot replay
it". Therefore a clinician at the workstation cannot clinically resolve a
device conflict there — resolution belongs to the device holder or an
authorized human workflow that does not yet exist. **[UNVERIFIED]** who that
human should be, and whether the current device screen gives them enough
context to decide. This is reported as a gap, not fixed by widening the desk
read (which would break the privacy contract).

---

## 4. Scenarios requiring human resolution — never an automatic winner

| Scenario | Required behaviour | Source | Evidence / status |
|---|---|---|---|
| Stale `outbox_conflict` on any eligible op | Keep the refused write; terminal `conflict`; no auto-retry; explicit Retry or Discard after review | ADR-P05-02; `OFF-06`, `OFF-09` | `outbox_conflict_test.sql` (4,5,6), `outbox_conflict_test.dart` (dead-letter + no auto-retry) — implemented at DB and device logic; device capture partial |
| `encounter_conflict` on save | Refuse; reload; re-enter as a new act; never merge text | `HC-01`, `DI-05`, G-65 | `encounter_conflict_test.sql` (2,3,4), `errors.ts:23` — implemented on workstation |
| Two conflicting addenda on a signed note | Both appended; clinical reviewer decides meaning | `HC-01`, `DI-05`, CS-04 | Append path implemented; reviewer role **[UNVERIFIED]** (G-63/G-68) |
| Consent grant from one device, revoke from another, while offline | Guard refuses the stale baseline; the meaning of "who sees what" is not decided by software | `PATIENT-IDENTITY.md` ID-08, §6; CS-01 | Guard implemented; two-device behaviour **[UNVERIFIED]** until baseVersion capture is live |
| Self-asserted allergy/condition edited on two devices | Stale edit refused and preserved; no field-level merge; a clinician must confirm before the fact is relied on | `HC-04` (override needs actor/time/reason), `HEALTHCARE-DOMAIN-MODEL.md` §2 `verification_status` | Guard implemented; clinical confirmation workflow **[UNVERIFIED]** |
| Suspected duplicate patient records with differing national identifiers | Block the merge; human resolves explicitly | `PATIENT-IDENTITY.md` §4 point 5, ID-07 | `/merge` ships (G-06), family summary deliberately absent pending consent decision |
| Cached result differs from a live result | Cached read visibly marked with its timestamp; a human treats the live result as authoritative | `OFF-10`, HC-02 (provisional until signed) | Marker implementation **[UNVERIFIED]** |
| Interaction/allergy safety check fails during any replay | Refusal stands; no conflict feature may supply an override | `CS-01`, `CLINICAL-SAFETY.md` §3 | Server-side checks implemented; G-82 remains held for a named safety officer |

**Prohibited by existing rules:** last-write-wins for clinical content
(`HC-01`); automatic merge of two notes (`DI-05`); auto-retry of a conflict
(`ADR-P05-02`); client-side version comparison (`ADR-P05-02`); adding an
encounter/order/dispense operation to the eligible enum without an ADR
(`OFF-01`); treating `baseVersion = 0` as a successful conflict check; widening
the staff outbox read to include payload or patient id.

---

## 5. Guardrails for Milestone 003 (review conditions, not new doctrine)

1. Device capture must put the **real** version in `_base_version` at every
   enqueue site; `0` must remain "no baseline captured", never "conflict
   checked". The guard's `<= 0` behaviour is a documented limit, not a passing
   state (`OFFLINE-CONFLICTS.md` ADR-P05-02 "Known limit").
2. No change to the four-operation eligible whitelist (`OFF-01`).
3. The version token stays derived from `patients.updated_at`; changing its
   definition invalidates queued baselines (`…0187` migration comment).
4. A refused write stays encrypted, user-stamped and human-actionable. No
   silent drop, no auto-retry (`OFF-06`, `OFF-09`, ADR-P05-02).
5. No clinical safety check may be moved client-side or bypassed by replay
   (`CS-03`, `CLINICAL-SAFETY.md` §3).
6. Any two-device proof must be a **measured observation** on two devices, not
   a pgTAP guard test alone. Until then G-27 stays PARTIAL and the claim stays
   `[UNVERIFIED]`.

---

## 6. Evidence index and what is not proven

| Named evidence | What it proves | Does not prove |
|---|---|---|
| `outbox_conflict_test.sql` (10) | Guard denies stale baseline; refused row preserved as `failed/outbox_conflict` with user id; fresh baseline accepted; duplicate key records once | Real device capture; clinical adjudication |
| `outbox_version_bump_test.sql` (12) | All five eligible RPCs change the token; rate limit survives the rewrite | Two devices replaying concurrently |
| `outbox_conflict_test.dart` (3) | Ciphertext at rest across restart; conflict refusal kept, visible, human-retryable; conflict row not auto-retried | Hardware backing of the keystore; a real handset conflict |
| `encounter_conflict_test.sql` (4) + two-session Playwright | Second stale encounter save refused; first note survives | Mobile app sends the version |
| `outbox_status_test.sql` (9) | Caller-scoped read, no payload | Staff can resolve a conflict |
| `CLINICAL-TESTING.md` scenario 17 | Acceptance test was written before the feature | Current coverage — its ❌ row is stale against the P-05 tests; not re-adjudicated here |

**[UNVERIFIED] list:** real-device two-device conflict; device capture of a
non-zero baseline at all call sites; keystore hardware backing; cached-read
timestamp marker on device; mobile `encounter_conflict` behaviour; who reviews
conflicting addenda; who adjudicates device conflicts; ADR-0017 text; any
usability or accessibility session. None of these is claimed as done.

## 7. Handoff

- **03-backend / 04-database:** this review adds no SQL requirement. Guardrails
  in §5 apply to the device capture work; do not treat this document as
  authorization for a new eligible op.
- **05-frontend:** `/outbox` is correctly read-only; do not add payload or
  patient identifiers to it. A conflict-adjudication surface needs a separate
  privacy decision.
- **09-qa:** the missing proof is a two-device observed conflict, not another
  guard unit test. Mark it as such in the milestone gate.
- **01-chief:** the only clinical-policy holds remain G-82 (named safety
  officer) and G-63/G-68 (named clinical reviewer). This review creates no new
  human decision; it records the ones the constitution already names.
