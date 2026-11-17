# Architecture Decision Records

Doc ID: WUMI-GOV-001 · v1.0 · One entry per decision that changed an interface,
a data model, a security boundary, or a user-visible behaviour.

Format: id · title · status · context · decision · rejected alternatives ·
consequences · reversal condition.

---

## ADR-0001 — Three surfaces, not one framework

**Status:** accepted (in force)
**Context:** patient handset, staff handset, desk workstation, marketing site.
**Decision:** Flutter for mobile/desktop-hardware; Next.js for the desk; static
site for marketing. One database behind all of them.
**Rejected:** (a) Flutter Web for the workstation — poor dense-table and print
behaviour, heavy first load on a clinic PC; (b) React Native for mobile —
discards 398 files and 999 passing tests; (c) one web app for everything — loses
offline, camera, QR, biometrics, and the APK already in distribution.
**Consequences:** two UI stacks must share one design language; that cost is
paid in `04-DESIGN/DESIGN-CONSTITUTION.md`.
**Reverse if:** a desk feature genuinely needs native hardware and Flutter
Desktop is chosen for that screen only.

---

## ADR-0002 — Business rules live in PostgreSQL; the API layer is thin

**Status:** accepted
**Context:** rules existed in Dart and would have been reimplemented in
TypeScript for the workstation.
**Decision:** every rule that can refuse an operation is a `SECURITY DEFINER`
`api_*` function. Flutter and Next both call it. No FastAPI/Node service exists.
**Rejected:** a service tier that owns validation — duplicates 127 RPCs and
creates two truths.
**Consequences:** Postgres is a hard dependency for every feature; a rule change
is a migration; RPC signatures are public contract (`API-01`).
**Reverse if:** a workload appears that Postgres cannot serve (long-running
media processing, third-party orchestration with fan-out) — then a service is
added as an adapter, not as a second rule owner.

---

## ADR-0003 — Schema is canonical in the mobile repo

**Status:** accepted
**Context:** two repos, one database.
**Decision:** all migrations and pgTAP tests live in
`wumi-health/supabase/`. The workstation consumes them and never defines schema.
**Consequences:** the workstation cannot ship a schema change alone; local reset
is run from `wumi-health`. Head is
`20261106000132_rails_ledger.sql`.
**Reverse if:** the platform grows its own non-clinical schema (analytics,
marketing) — that gets its own migration folder and its own database, not this
one.

---

## ADR-0004 — Enforce TOTP, do not bypass it

**Status:** accepted
**Context:** staff could not complete MFA in the workstation; the easy path was
to skip the challenge in dev.
**Decision:** the workstation performs a real `challenge` → `verify` to reach
`aal2`, middleware blocks typed URLs, and dev codes are generated locally
(`scripts/dev-totp.mjs`) from fixed seed factors. Bypassing MFA would have made
every later security claim false.
**Consequences:** a `db reset` no longer locks staff out because `seed.sql` writes
fixed dev factors; those secrets are dev-only and marked so.
**Reverse if:** never for bypass. Production factors are real enrolments.

---

## ADR-0005 — Billing starts from the queue, not a CNIC box

**Status:** accepted
**Context:** reception needs to bill; `api_lookup_patient` is clinician-gated.
**Decision:** billing opens from the queue's **Bill** action on an already-known
patient. The lookup RPC is not widened.
**Rejected:** giving reception the clinical lookup RPC — a privacy regression for
a UI convenience.
**Consequences:** a walk-in with no appointment must be registered/arrived first.
That is the correct real-world order.
**Reverse if:** a dedicated, minimal front-desk identity RPC exists that returns
only name + record id + balance, audited as a front-desk read.

---

## ADR-0006 — Rails accrue only on collected money

**Status:** accepted, revisit at settlement build
**Context:** the 2.5% take could be modelled on invoiced, collected, or settled
amounts.
**Decision:** accrue inside `api_record_payment`, on the amount actually
collected. `rails_entries.source` already allows `lab` and `dispense` later.
**Rejected:** accruing at issue — books revenue that may never arrive.
**Consequences:** an unpaid invoice contributes nothing; refunds must produce a
negative entry (PAY-04).
**Reverse if:** a partner contract prices on invoiced GMV instead.

---

## ADR-0007 — pgTAP is the schema acceptance gate

**Status:** accepted
**Context:** migrations were verified by "it ran".
**Decision:** `supabase db reset` + `supabase test db` green is the only accepted
proof for schema work. 53 files / 1238 assertions today; no decrease allowed.
**Consequences:** every new rule ships with a test asserting both the success and
the refusal.
**Reverse if:** never. Add more layers, never fewer.

---

## ADR-0008 — The database refuses money and clinical writes from clients

**Status:** accepted
**Context:** RLS policies alone allowed a determined client to attempt writes.
**Decision:** money and PHI tables have SELECT policies only; every write is an
RPC that re-checks authority and writes an audit row.
**Consequences:** a client-side bug cannot corrupt a ledger. A missing RPC is a
hard blocker rather than a workaround.
**Reverse if:** never.

---

## ADR-0009 — CI gates only what the pipeline can prove

**Status:** accepted (2026-11-08)
**Context:** Neither repository had CI. Every quality claim in this constitution
was therefore an assertion by the author. Two constraints shaped the design: the
workstation's e2e suite needs the schema repo, which is private; and a required
check that cannot pass is worse than no check, because it teaches the team to
ignore red.
**Decision:** three workflows. `wumi-health` runs analyze, tests, and pgTAP from a
database rebuilt by `db reset`, plus gitleaks. `wumi-platform` runs lint, build,
gitleaks and a critical-only runtime `npm audit` as **blocking** gates, and the
Supabase + Playwright suite as a **non-blocking** job that fails loudly when its
prerequisite secret is absent. Totals are never hardcoded: the pipeline enforces
"zero failures", not "1218 assertions".
**Rejected alternatives:** one monorepo pipeline (the repos have different
toolchains and different owners); hardcoding expected test counts (adding a test
would need a workflow edit); making e2e required before the token exists
(permanently red required check); full `npm audit` (dev-only advisories with no
fix path would block every PR).
**Consequences:** every claim in `ACCEPTANCE-THRESHOLDS.md` now has a command
behind it. The e2e gate is real but manual/nightly until `WUMI_SCHEMA_TOKEN`
exists — G-76 tracks promoting it.
**Reverse if:** the repos merge, or GitHub Actions becomes unavailable.

---

## ADR-0010 — Patient identity is provider-independent

**Status:** accepted (2026-11-08)
**Context:** The NADRA/Nishan proposal makes a national identity provider the
gateway to patient onboarding and, in its strongest form, the basis of the patient
record. That is a single point of failure across three axes: availability (a
provider outage must not stop a clinic), licence (a contract can lapse or be
refused), and correctness (a provider can be wrong, and a wrong overwrite of a
name is unrecoverable). It is also unnecessary: the record already has a stable
internal key.
**Decision:** `patients.id` (uuid) is the only patient key. National identifiers
are rows in `patient_identifiers`, encrypted, blind-indexed for search, carrying a
verification *state* derived from an append-only `identity_verifications` event
log. A provider is a row in `identity_providers`, disabled by default, callable
only through an adapter. A verification outcome writes the event and the
identifier's state — never a demographic or clinical field. Registration never
depends on a provider being reachable or licensed.
**Rejected alternatives:** CNIC as primary key (renumbering and correction become
migrations); a provider-issued identifier as the record id (lock-in); a boolean
`is_verified` column (no history, no attribution, no cost, no expiry).
**Consequences:** Wumi can add or drop a provider without touching the patient
model; "verified" is always explainable by an event; a provider assertion that
disagrees with the record is a reconciliation task, not a silent write.
**Reverse if:** never. This is the property that keeps a national contract from
becoming an architectural dependency.

---

## ADR-0011 — The integration adapter is a module, not a service

**Status:** accepted (2026-11-08)
**Context:** The proposal specifies a "National Identity & Interoperability
Layer" with a service registry, per-provider adapters and a FastAPI component.
Wumi runs Postgres + Next.js + Flutter; there is no Python service and no
operational capacity to run one for an outbound HTTP call.
**Decision:** one adapter module beside the existing server surface, holding the
provider credential (Vault), selecting a service row, mapping the response, and
calling `api_record_identity_verification` as `service_role`. State, permissions,
idempotency and audit live in Postgres. Adding a provider means adding a registry
row and one mapping function, not a deployment.
**Rejected alternatives:** a microservice per provider (six places to fix one auth
change); adapter logic in the Flutter app (credential in a client — forbidden by
S-08); `pg_net` from the database (secrets and TLS handling inside SQL).
**Consequences:** one place to audit, one place to disable, one place to rate-limit.
The boundary is a database contract (`identity_verifications`), so a future
provider, or a future separate service, can replace the module without touching
the patient model.
**Reverse if:** more than three providers with genuinely different transports, or
a provider requiring mTLS and IP allow-listing that the app runtime cannot hold.

---

## ADR-0012 — A merge records a relationship; it never moves or deletes a row

**Status:** accepted (2026-11-13). Schema and patient reads implemented in
`20261113000146_patient_merge.sql` + `20261113000147_patient_family_reads.sql`; 17 pgTAP
assertions and one Playwright test. **Not implemented:** no screen starts a merge, and the
clinician summary, care thread and lookup still read the id they are given.
**Context:** Two records for one person happen for ordinary reasons: a patient registered
with a B-form and later with a CNIC, a name spelled differently at a second desk, a walk-in
with no identifier who returns with one. Today nothing joins them, so a clinician can read
half a history and believe it is whole — the failure is silent and clinically dangerous.
The obvious fix (re-parent every child row onto the survivor and delete the loser) writes
to 23 foreign keys, destroys the fact of where a note was recorded, and cannot be undone
without a second, equally destructive operation.
**Decision:** merge is a recorded relationship between two patient rows.
1. `patients` gains `merged_into uuid REFERENCES patients(id)`, `merged_at`, `merged_by`,
   `merge_reason`. Nothing is deleted, ever, and no child row is re-parented.
2. `public.patient_root(uuid)` follows exactly one hop and returns the surviving id. A chain
   (A→B where B→C) raises `merge_chain` rather than resolving silently; a self-merge raises
   `merge_self`.
3. Reads resolve through `patient_root`, so a chart, a report or a lookup answers with the
   whole history. The answer also carries which id was asked for and that it was merged,
   so the screen can say so instead of pretending the id never existed.
4. Writes do **not** resolve: a write addressed to the merged row raises `patient_merged`.
   A stale tab must not silently append to a record it is no longer looking at.
5. Identifiers stay where they were recorded. `patient_identifiers` has `UNIQUE (patient_id,
   type)` and a global unique CNIC index, so moving them is the one part that can conflict;
   leaving them makes CNIC lookup find the merged row, which then resolves — the behaviour a
   desk actually wants, with no constraint fighting.
6. Unmerge clears `merged_into`. It is refused if the survivor has itself been merged since,
   so a chain can never be created by undo. Both directions are audited with actor and reason.
7. Merging requires a permission that does not exist yet — `patient.merge`, granted to
   facility administrators only — and both rows must belong to the caller's facility.
8. A merge is never automatic. No fuzzy name/DOB matching, no probabilistic score, no
   background job: a human who can see both records decides, and says why.
**Rejected alternatives:** re-parenting children (destroys provenance, 23 keys, unmerge
becomes a rebuild); deleting the duplicate (unrecoverable, and the audit trail would be the
only record of a person); a `merged` boolean on `patients` (no target, no actor, no reason,
no undo); resolving chains transitively (hides a data-quality problem instead of raising it);
identifier-level merge only (leaves the two charts separate, which is the actual harm).
**Consequences:** search, lists and counts must filter or resolve merged rows — a list that
shows both is a bug, and a report that counts both is a wrong number. The patient record page
needs one honest line ("this record was merged into … on …"), and every `api_*` that takes a
patient id needs the resolver call, which is the real cost of this ADR.
**Reverse if:** a regulator requires one physical row per person, or reporting cannot be made
correct with a resolver. Both would be cheaper to learn now than after a merge table exists.

---

## ADR template

```
## ADR-NNNN — <title>
Status: proposed | accepted | superseded by ADR-MMMM
Context:
Decision:
Rejected alternatives:
Consequences:
Reverse if:
```

---

## ADR-0013 — Rate limiting lives in a trigger, and the coverage is counted

**Status:** Accepted · 2026-11-15 · P-06 · gaps G-18, G-30, G-35

### Context

Three search RPCs and break-glass had a limit; the other ~140 `api_*` functions had none. A stolen
session could hammer the database, and an expensive export cost the same as a cheap list.

### Options

1. **PostgREST pre-request hook** (`pgrst.db_pre_request` on `authenticator`). One function, every
   request, no edits. *Tried and rejected.* On this stack (PostgREST reporting 16.5 behind Kong) the
   setting was accepted by the role, `NOTIFY pgrst, 'reload config'` was issued, the REST container was
   restarted, and the hook function was **never called** — a probe table stayed empty across a real
   `POST /rest/v1/rpc/`. An enforcement point that cannot be shown to fire is not an enforcement point.
   It would also only cover PostgREST traffic, not a direct SQL caller.
2. **A guard call at the top of every `api_*`.** Precise, but 94 of 144 functions write and all of them
   would need editing in one migration — the change that breaks a call path nobody tested — and it still
   misses a direct SQL writer.
3. **A trigger on every table.** Every write passes through it regardless of which function or client
   made it, which is the same argument the audit trigger already won.

### Decision

Option 3 for writes: `authz.rate_limit_write()` attached to all 63 public base tables, bucket
`db_write`, 240 rows per caller per minute. It skips when `auth.uid()` is null, so migrations, the seed,
`pg_cron` and pgTAP fixtures are not throttled — throttling infrastructure would make the database
unusable rather than safer.

Option 2 remains for reads, and it is **measured, not assumed**: `authz.rate_limit_unwired()` lists every
`api_*` whose body does not call `authz.rate_limit`, with a `writes` flag. At the time of writing that is
**94 writing and 50 reading functions**. The pgTAP gate asserts the list only shrinks.

### Consequences

- A write burst is refused at the table with `rate_limited`, whichever RPC made it, including a future
  writer that forgets.
- Reads are not yet covered. G-18 and G-30 stay **partially closed** with a count, not "done".
- The 240/minute ceiling is a judgement, not a measurement of real clinic behaviour — no clinic has run
  on this system. It is the first number to revisit after real sessions.
- A legitimate bulk import by a signed-in user would hit the ceiling. Today no such import exists; if one
  is added it must run as infrastructure or take an explicit exemption, and that exemption is itself a
  gap.

### The test that proves it

`supabase/tests/rate_limit_test.sql` — 8 assertions: the budget counts, refuses the call after it, is
per-user, fires at the table on the 241st write, leaves reads alone, and does not throttle a caller with
no identity.

---

## ADR-0014 — Offline payload encryption uses a keystore-held AES key, not SQLCipher

**Status:** ACCEPTED 2026-11-17 · P-05
**Context:** queued outbox payloads held PHI in plaintext in the device database. Two options were
measurable: SQLCipher (encrypts the whole file; needs a new dependency and a schema migration for an
already-shipped DB) or AES-GCM through the project's existing `ColumnCipher`, with the 256-bit key in
`flutter_secure_storage` (Android Keystore / iOS Keychain).
**Decision:** use the existing `ColumnCipher` path with an injectable key for tests. No new dependency;
every enqueue goes through `OutboxDatabase.enqueue`, so there is one insertion path to audit.
**What it costs:** the key's hardware backing is `[UNVERIFIED]` — this environment has no device or
platform channel to measure it, and the global test harness mocks that channel with a fixed key. Raw
bytes and restart survival are proven by `test/core/outbox_conflict_test.dart`; "hardware-backed" is
not claimed.
**What breaks if reversed:** importing SQLCipher later would require a migration of existing queues
and a new dependency decision. The dead-letter/conflict machinery is independent of the cipher and
would not change.

## ADR-0015 — FHIR mapping lives in the database, not a TypeScript module

**Status:** ACCEPTED 2026-11-17 · P-09
**Context:** the export could be a TS mapping layer beside the server surface, or SQL functions next
to the data they serialise. The workstation, the mobile app and any future client must produce the
same bundle.
**Decision:** emit the bundle in `public.api_export_fhir_bundle(p_patient_id)` (…0169), behind the
same `authz.has_patient_access` gate as the chart and record export. A download writes one audited
disclosure row. Full rationale and the resource → table → columns mapping table are in
`docs/interop/FHIR-EXPORT.md`.
**What it costs:** mapping logic is SQL, which is harder to unit-test in isolation than TS; the
golden-bundle pgTAP fixture is the compensating control (27 seeded resources compared field by field).
Structural JSON validation only — no external FHIR validator was assumed or run.
**What breaks if reversed:** a TS mapper would become a second place where a clinical code is
interpreted, and two clients could disagree about what "this patient's FHIR" means.

---

## ADR-0017 — Eligible offline writes share one patient version token

**Status:** ACCEPTED 2026-11-17 · P-05 / G-27 · migration `…0186`
**Context:** `authz.outbox_current_version()` derives the conflict token from
`patients.updated_at` in microseconds for every outbox-eligible operation. Identity
writes already bumped that column, but consent grant/revoke and the three
self-asserted-fact RPCs did not, so two devices editing those records offline saw
an identical token and the database guard could not detect the conflict.
**Decision:** each of the five eligible target RPCs bumps `patients.updated_at =
now()` after a successful write. The token definition is deliberately UNCHANGED.
**Rejected:** (a) a new per-patient revision counter — every baseline already
queued on a device holds a microsecond token and would be invalidated on rollout;
(b) doing the comparison in Dart — two clients would own the rule; (c) table
triggers on `consents` / `allergy_intolerances` / `conditions` — smaller diff but
they would bump the token for every writer, including clinician-entered facts and
no-op re-grants, widening behaviour beyond the five eligible operations.
**Caveat (accepted):** `now()` is transaction-start time, so two writes to the
same patient within ONE transaction carry the same token. Each of these RPCs
performs one patient-scoped write, so this is acceptable; a future multi-write RPC
must not assume the token advances inside its transaction.
**Consequences:** conflict detection now has a moving token for all eligible ops.
It is still NOT live end to end: Flutter capture sites pass `baseVersion = 0`, and
a cold offline start has no cached token (blocker B). Until both close, device-
to-device detection remains `[UNPROVEN]`.
**Reverse if:** a target RPC starts writing several patient rows in one transaction
and needs per-write ordering — then introduce a versioning scheme with an explicit
back-compat branch for queued baselines.
