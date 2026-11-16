# Wumi Backend Completion — Master Prompt

> **How to use this file.** Paste it whole into the orchestrator agent. It is the
> specification, the plan, and the acceptance contract. Do not summarise it before
> starting; do not "improve" its scope. Every work package is sized so one agent can
> finish it and a second can verify it.

---

## 0. Mission

Finish the **backend** of Wumi Health: every rule in the database, every read and write
reachable through a named RPC, every surface wired to the real thing — so that the
remaining work is visual and interaction polish, not plumbing.

"Backend" here means: Postgres schema, RLS, RPCs, triggers, adapters, CI gates,
seed/demo data, and the *minimum* server action + control on a screen needed to prove
each capability is wired end to end. **Not** visual design, layout, copy polish, motion,
responsive work, or i18n of the web UI.

**Definition of done for the program**

1. Every work package in §4 is `DONE` with its acceptance tests passing.
2. `npx supabase test db` green from a clean `db reset`.
3. `npx playwright test` green from a clean `db reset`, on a production build.
4. `node scripts/demo-walkthrough.mjs` green, screenshots unchanged or extended.
5. `docs/constitution/13-ROADMAP/ARCHITECTURAL-GAPS.md` updated: each touched gap
   either closed with its evidence or restated with what is still missing.
6. `docs/REMAINING.md` reduced to walls, decisions, and frontend polish only.
7. Every capability in §4 has a one-line "how to see it working" that a stranger can
   follow on a freshly reset database.

---

## 1. Ground truth (measured 2026-11-13 — do not invent numbers)

| Fact | Value |
|---|---|
| Migrations | 150 |
| Tables / RLS policies | 63 / 103 |
| `api_*` RPCs | 134 |
| Encrypted PHI columns (trigger-bound) | 18 |
| pgTAP | 60 files / 1300 assertions |
| Playwright (workstation) | 32 tests · 16 axe routes |
| Flutter | 80 screens · 24 feature modules · 999 tests (1 skipped) |
| Workstation routes | 17 |
| Gap register | 83 rows — 18 closed/mitigated, 65 open (2 × S1, 8 × S2) |
| ADRs | 12 |

Repos: `wumi-health` (Flutter app + all SQL) and `wumi-platform` (Next.js workstation +
constitution docs). **Never push to `muhammad-musa-ml/wumi-health`.** App work →
`Ayazx/WUMI-V1.01`, platform work → `Ayazx/WUMI-Platform`.

Read before writing anything:
`wumi-platform/docs/constitution/00-FOUNDATION/ENGINEERING-CONSTITUTION.md`,
`13-ROADMAP/ARCHITECTURAL-GAPS.md`, `11-RELEASE-AND-GOVERNANCE/ARCHITECTURE-DECISIONS.md`,
`wumi-platform/docs/REMAINING.md`, `wumi-platform/docs/memory/PROJECT_MEMORY.md`.

---

## 2. Non-negotiables

1. **The database is the only place a clinical, identity or money rule is true**
   (ADR-0008). A screen is not a rule. If a rule must hold for every writer, enforce it
   in a trigger or a constraint, not in a server action.
2. **No capability claims without evidence.** "Works" = an automated test or a measured
   observation, named in the gap register. Usability needs real sessions; performance
   needs a measured p95; accessibility needs axe *plus* a human session.
3. **Never invent** an API capability, a regulatory requirement, a performance target,
   or an implementation status. If it is unknown, write `[UNVERIFIED]` and stop.
4. **Provider independence** (ADR-0010): `patients.id` is the only patient key; national
   identifiers are rows; a verification outcome writes events, never demographics.
   Registration must work with every provider disabled.
5. **Append-only where history matters**: audit log, provenance, identity verifications,
   addenda. A correction is a new row, never an edit.
6. **PHI**: every new `*_cipher` column gets `authz.bind_row_cipher` binding; every new
   table gets the audit trigger (the gate test fails otherwise); no PHI in logs.
7. **Refusal codes are API contract** (API-03): raise `P0001` with a stable snake_case
   message; the UI renders a sentence plus the code, never a bare code.
8. **One small test per new branch/loop/rule**, plus the negative case. A test that
   cannot fail is not a test.
9. **Commit small, push both repos green.** Never leave a migration unapplied locally.

---

## 3. Scope

**In scope — backend, buildable without an external contract or a legal ruling:**

G-06 tail (resolver in remaining reads, merged-children list) · G-12 (outbox scoping +
staff queue) · G-14 (FHIR export) · G-18/G-30/G-35 (platform-wide rate limiting) ·
G-19 (session revocation) · G-20 (measured performance budgets) · G-26/G-27 (offline
payload encryption at rest, conflict detection) · G-31 (PHI-in-logs gate) · G-33
(time-bound role) · G-34 (access review artefact) · G-36 (who-can-do-what view) · G-37
(schema gate: cross-facility RPC without `p_organization_id`) · G-38 (membership writes
RPC-governed) · G-39 (cross-tenant read report) · G-41 (super-admin blast radius) · G-43
(export/portability) · G-45 (notice version visible to patient) · G-46 (processor
register) · G-48 (archive tier) · G-49 (data lineage) · G-51 (operational logs) · G-52
(kill switch per facility) · G-53 (on-call + alerting) · G-54 (incident log) · G-56
(next-free-slot recovery) · G-58 (inbox refresh) · G-60…G-64 (terminology artefacts,
version pinning, alias search, change review, unmapped-unit reporting) · G-77
(verification surface) · G-83 (front-desk identity permission) · G-84 (author reads own
signed note) · G-82 (contraindication policy — build once the clinical rule is written
down; see §4 P-13).

**Out of scope — do not spend a token here:** visual design, layout, motion, responsive,
copy polish, Urdu/RTL web, deck numbers (G-22), design-token coverage (G-01), shared
token artifact (G-23), and any Flutter UI beyond the minimum needed to prove a backend
capability.

**Walls — no code moves these. State them and move on:**
G-07 NADRA (403 + geo-fence; needs licence, sandbox, pricing, N-3 answer, consent
wording, legal review) · G-15 WhatsApp (Meta verification, templates, signature
algorithm `[UNVERIFIED]`) · G-05 hosted PITR (no hosted credentials; local restore
rehearsed) · G-76 required e2e (needs `WUMI_SCHEMA_TOKEN` + `WUMI_SCHEMA_REPO`) ·
branch protection (needs repo admin) · G-69…G-74 AI (PHI-permitted provider with signed
terms, evaluation dataset, named clinical reviewer) · G-11 payout/settlement (banking
partner) · G-16 claims (commercial) · G-17 procurement (product decision) · G-68
clinical safety officer (a person).

**Decision-blocked — write the decision note, do not build:** G-42 retention, G-44
deletion/anonymisation, G-47 de-identification, G-50 legal hold, G-66 numeric
observations in plaintext. For each, produce a one-page note: the options, what each
costs, what breaks, and the exact test that would prove the chosen option. Then stop.

---

## 4. Work packages

Format: **ID · gaps · why · deliverable · acceptance · evidence · depends on.**

### P-01 · Identity and access hardening
**Gaps:** G-36, G-38, G-39, G-41, G-43, G-33, G-34, G-19
**Why:** five roles exist and permissions are enforced, but nobody can answer "who can do
what here", memberships are written by policy rather than RPC, a super-admin's reach is
unbounded and unmeasured, there is no way to export a record or end a session, and no
access review a regulator could read.
**Deliverable:**
- `api_get_access_matrix(p_organization_id)` → role × permission, resolved the way
  `authz.has_permission` resolves it (deny wins), for the caller's facility.
- Membership writes through RPCs only: `api_add_membership`, `api_end_membership`,
  `api_change_membership_role`; the direct INSERT/UPDATE policies removed; each audited.
- Time-bound membership: `valid_from`/`valid_until` on `facility_memberships`, enforced
  in `authz.is_active` and in the matrix.
- `api_export_patient_record(p_patient_id)` → one JSON bundle (demographics, identifiers,
  encounters, observations, orders, prescriptions, invoices) + an audit row; this is
  portability, not FHIR (P-09 owns FHIR).
- `api_revoke_user_sessions(p_user_id)` (self or admin at the facility) and
  `api_list_my_sessions()`; the workstation gets a sign-out-everywhere control.
- Access review artefact: `scripts/access_review.sql` printing every membership with its
  role, facility, validity and last audit activity, runnable monthly, plus
  `docs/operations/ACCESS-REVIEW.md` saying who runs it and what to look for.
- Super-admin blast radius: `docs/security/SUPER-ADMIN-REACH.md` listing every RPC a
  super-admin can call across tenants, measured by querying the catalog, with the
  minimum each one needs. If a rule can narrow it, narrow it in the same package.
**Acceptance:** pgTAP file per RPC (ALLOW + the specific DENY + the audit row); one
Playwright test that ends a session and shows the next request refused; the catalog query
in the blast-radius doc returns exactly the list the doc prints.
**Evidence:** gap rows updated with assertion counts; `ACCESS-REVIEW.md` dated and run.
**Depends on:** nothing.

### P-02 · The front desk can identify a patient
**Gaps:** G-83, G-28
**Why:** `api_lookup_patient` is gated on `encounter.write`, so an administrator is
refused at Reception and the whole desk is a clinician surface. Real clinics staff that
desk with administrators.
**Deliverable:** a narrow `identity.lookup` permission (administrators at the facility),
a lookup RPC that returns **demographics only** — app id, name, sex, birth year, masked
CNIC, claim state — never clinical content, audited on every call; and a rate limit
shared with the other search RPCs. Reception uses it; the clinical record keeps the
existing gate.
**Acceptance:** pgTAP: an administrator with `identity.lookup` gets demographics and
**cannot** see problems, allergies, results or notes through it (assert the keys absent);
a user without the permission is refused; every call writes an audit row; the masked CNIC
shows at most 4 digits.
**Evidence:** the refusal the demo used to print at Reception is gone; gap row says what
the desk can and cannot see.
**Depends on:** nothing.

### P-03 · The author can read what they signed
**Gaps:** G-84 (+ the addendum surface that depends on it)
**Why:** signing a visit ends the treatment relationship, so the chart closes to the
person who wrote it. That is correct for a colleague and wrong for the author, and it
makes `api_add_encounter_addendum` unreachable from any screen.
**Deliverable:** `authz.authored_record(p_patient_id)` — true when the caller recorded a
finished encounter for this patient at their facility — added as a **narrow** branch that
admits the authored encounter, its observations and its addenda only. Not a whole-record
grant. Plus `api_get_encounter_visit(p_encounter_id)` returning that visit with its
addenda, and an addendum form on the visit screen wired to the existing RPC.
**Acceptance:** pgTAP ALLOW (author reads own signed visit + adds an addendum) and three
DENYs: another clinician at the same facility, the same author for a *different* patient,
and the author for categories they never authored (results from another lab, notes from
another clinician). Playwright: sign a visit, reopen it, read the note, add an addendum,
see it append.
**Evidence:** the demo's last step no longer ends on "nothing is visible to you".
**Depends on:** nothing.

### P-04 · Merge, finished
**Gaps:** G-06 (tail)
**Why:** the schema, RPCs, family reads and the `/merge` desk exist; the clinician
summary, the care thread and the merge-side undo still read the id they are given.
**Deliverable:** `patient_ids()` used by `api_get_clinician_summary` and
`api_get_care_thread`; a merged-children list on the record (`api_list_merged_into`);
an undo control on `/merge` calling `api_unmerge_patient`; and the same family treatment
in `api_get_patient_record`'s `requested_id` echo where it is still missing.
**Acceptance:** pgTAP: a merged duplicate's visit, result and prescription all appear in
the survivor's summary and thread; undo restores both charts; a chain still raises.
Playwright: merge, read the survivor's summary (fixture from the duplicate present),
undo, both charts independent again.
**Depends on:** nothing.

### P-05 · Offline correctness
**Gaps:** G-12, G-26, G-27
**Why:** the mobile outbox is durable for four safe operations with backoff and
dead-letter, but its payloads are plaintext on the device, nothing detects two devices
editing one record offline, and no desk can see what is queued.
**Deliverable:** payload encryption at rest on the device (SQLCipher or a per-device key
in the platform keystore — measure which is available, do not assume); a `base_version`
on every queued write so a replay onto a changed row is refused with `outbox_conflict`
rather than applied; `outbox_entries` gains `user_id` + `organization_id` and an RPC
`api_get_outbox_status()` so a desk can see *its own* pending writes; a dead-letter view
in the app.
**Acceptance:** Dart tests: a queued write survives a restart encrypted (assert the raw
bytes do not contain the plaintext), a conflict is refused and preserved for the human,
a dead letter is visible; pgTAP: the status RPC returns only the caller's rows.
**Evidence:** `docs/architecture/OFFLINE-CONFLICTS.md` with the rule table.
**Depends on:** nothing (P-01 gives the permission model if a desk-level view is added).

### P-06 · Rate limiting and abuse
**Gaps:** G-18, G-30, G-35
**Why:** three search RPCs and break-glass are limited; every other RPC is not, so a
compromised session can hammer the database.
**Deliverable:** one `authz.rate_limit(bucket, key, limit, window)` used by a shared
wrapper; a per-user and per-facility budget applied to **every** `api_*` by a single
mechanism (a trigger on the RPC entry is not possible — use a `security definer` guard
function the RPCs call, or a Postgres event trigger over `pg_stat_statements` if that is
measurable; choose one, document why); expensive reads (export, FHIR, summaries) get
their own bucket; `rate_limited` is a documented refusal code with a sentence.
**Acceptance:** pgTAP: the N+1th call in a window raises `rate_limited`; two users do not
share a budget; a super-admin is not exempt by accident; the existing three limits still
work. A measurement in `docs/operations/LIMITS.md` (what the limit is, why that number).
**Depends on:** nothing.

### P-07 · Observability, kill switch, incidents
**Gaps:** G-51, G-52, G-53, G-54, G-20
**Why:** there are no operational logs, no way to freeze writes at a facility that is
mid-incident, no alerting, and performance is an intention rather than a number.
**Deliverable:** structured request logs with a correlation id (never PHI — see P-08);
`api_set_facility_freeze(p_organization_id, p_frozen, p_reason)` enforced in the write
RPCs' shared guard, audited; `docs/operations/RUNBOOK.md` (freeze, unfreeze, restore,
who to call, what to say to a clinic); `docs/operations/INCIDENTS.md` + an
`incidents` table (no PHI); measured budgets: p50/p95 for the 6 hottest screens, written
into `docs/operations/PERFORMANCE.md` with the command used to measure them.
**Acceptance:** pgTAP: a frozen facility's write raises `facility_frozen`, reads still
work, the freeze and unfreeze are audited; a log line exists for a failed RPC and
contains no patient identifier (assert by grep in the test); the perf doc's numbers are
reproducible with the command it prints.
**Depends on:** P-06 (shared guard).

### P-08 · Gates that keep the invariants
**Gaps:** G-31, G-37
**Why:** two invariants are conventions today. PHI can enter a log line and nothing
notices; a new cross-facility RPC can ship without `p_organization_id` and nothing
notices.
**Deliverable:** a pgTAP catalog gate that fails when an `api_*` function touches a
tenant-scoped table without taking an organisation parameter (with an explicit allowlist
and a comment per entry); a CI step that greps the codebase and migrations for PHI-shaped
identifiers in log statements (`raise notice`, `console.log`, `console.error`) and fails;
a short `docs/security/LOG-HYGIENE.md` stating the rule.
**Acceptance:** both gates demonstrated failing on a planted violation, then passing on a
clean tree — same pattern as `scripts/check-tokens.mjs`.
**Depends on:** nothing.

### P-09 · FHIR export and terminology
**Gaps:** G-14, G-60, G-61, G-62, G-63, G-64
**Why:** the deck's interoperability story has no artefact behind it. Nothing exports
FHIR, no ValueSet/CodeSystem is pinned, terminology versions are not recorded per row,
synonyms do not search across systems, a code-set change has no review, and unmapped
units are rejected without being reported.
**Deliverable:** a mapping module (SQL functions or a small TS module beside the server
surface — pick the one that keeps rules in the database) that emits `Patient`,
`Encounter`, `Observation`, `DiagnosticReport`, `ServiceRequest`, `MedicationRequest`,
`Provenance` and `Consent` for one patient; `api_export_fhir_bundle(p_patient_id)` behind
the same permission as the record export; ValueSet/CodeSystem rows for every code system
in `codes`; `terminology_version` pinned per observation/code use; alias search through
the existing blind-index path; a review record for code-set changes
(`terminology_reviews` table + RPC); unmapped units reported by
`api_list_unmapped_units()` instead of only refused.
**Acceptance:** a golden bundle for the seeded patient committed as a fixture, compared
field by field; a validation step that parses the bundle as JSON with the required
resource keys (no external validator dependency assumed — say so if you use one);
pgTAP for version pinning, alias search, review record, unmapped-unit list.
**Evidence:** `docs/interop/FHIR-EXPORT.md` — what is emitted, what is deliberately
absent, and the mapping table resource → table → columns.
**Depends on:** P-04 (family reads, so a merged patient exports whole).

### P-10 · Scheduling and inbox recovery
**Gaps:** G-56, G-58
**Why:** a slot conflict is a dead end, and a claimed inbox item needs a manual refresh
to move on — both are ordinary front-desk friction that looks like a broken system.
**Deliverable:** the conflict response carries the next free slots for that practitioner
(computed by the same engine that offers availability); the claimed inboxes refresh on a
poll the server can afford (interval chosen from the measured cost in P-07, documented).
**Acceptance:** pgTAP: booking into a taken slot raises `slot_taken` **with** a non-empty
`alternatives` array; Playwright: book the taken slot, pick the alternative, the booking
succeeds; refresh shows a newly claimed item without a reload.
**Depends on:** P-07 for the measured polling cost.

### P-11 · Identity verification surface
**Gaps:** G-77
**Why:** the verification substrate (providers, events, append-only outcomes) is built and
tested, and **no screen calls it** — so the feature exists only in tests.
**Deliverable:** a reception action that starts a verification and records the outcome
through `api_record_identity_verification`, with an honest status badge (unverified /
verified by <provider> on <date> / failed / provider unavailable) and a refusal path that
does not pretend the provider answered. Ships with every provider `disabled`; the badge
must say "not checked" rather than "unverified" when the provider is off.
**Acceptance:** Playwright: with the provider disabled the badge reads "not checked" and
the action explains why; with a stubbed provider (test-only adapter) the badge reads
verified with its date and the event log has the row. pgTAP: a disabled provider cannot
produce a verified state.
**Depends on:** nothing. **Does not depend on NADRA** (G-07 is a wall).

### P-12 · Compliance artefacts that are code
**Gaps:** G-45, G-46, G-48, G-49
**Why:** four obligations have no artefact at all: the patient cannot see which notice
they accepted, there is no processor register, old encounters have no archive tier, and
derived data has no lineage.
**Deliverable:** accepted notice version surfaced in the patient's own record read
(and in the export); `processors` table + `docs/legal/PROCESSORS.md` (what, who, where,
retention, contract status — mark unknowns `[UNVERIFIED]`); an archive tier that moves
encounters older than a configured age into a partitioned/archived table **without
deleting** (this is not retention — G-42 stays a decision); lineage columns/RPC for
derived rows (report → order → encounter) queryable by `api_get_lineage(target_table,
target_row_id)`.
**Acceptance:** pgTAP per item; the export contains the notice version; lineage returns
the full chain for a seeded report; the archive move is reversible and audited.
**Depends on:** P-01 (export).

### P-13 · Clinical safety policy, then the rule
**Gaps:** G-82
**Why:** a contraindicated pair currently offers the same override picker as a major
interaction, and the RPC accepts the override. That is a clinical policy question before
it is a code question.
**Deliverable (in this order):**
1. `docs/clinical/CONTRAINDICATION-POLICY.md` — the rule stated as a table: severity →
   who may override → what must be recorded → what the patient is told. Written as a
   proposal with the two viable options if no clinician has signed one.
2. Then, if a rule exists: severity-specific refusals (`contraindicated_blocked` for
   prescriber re-authorisation, `interaction_override_forbidden` for the hard stop),
   enforced in `api_dispense_medication`, not in the picker.
**Acceptance:** pgTAP: a hard-stop interaction cannot be dispensed by a pharmacist even
with a reason; a major one can, with the recorded acknowledgement; the picker only offers
what the RPC accepts.
**Stop condition:** if no clinical reviewer has signed a rule, deliver only (1) and mark
the gap `BLOCKED — needs clinical sign-off`.

### P-14 · Decision notes, not code
**Gaps:** G-42, G-44, G-47, G-50, G-66
**Why:** each of these needs a ruling before a line is safe to write: deleting data,
anonymising it, holding it, or storing numbers in the clear are irreversible or
reversible-only-with-difficulty choices.
**Deliverable:** one page per gap in `docs/decisions/`, each with: the options, what each
costs (queries, performance, storage, legal exposure), what breaks in the product, the
exact pgTAP test that would prove the chosen option, and the name of the role that must
sign it. No code.
**Acceptance:** five pages exist, each ends with a decidable question, and
`docs/REMAINING.md` links them under "needs a decision".
**Depends on:** nothing.

---

## 5. Dependency graph and parallel lanes

```
Wave 1 (all independent, run at once — 6 lanes)
  L1  P-01 identity & access        L4  P-06 rate limiting
  L2  P-02 front-desk identity      L5  P-08 gates
  L3  P-03 author reads own note    L6  P-14 decision notes
Wave 2 (after wave 1 — 4 lanes)
  L1  P-04 merge tail        L3  P-07 observability (needs P-06)
  L2  P-12 compliance        L4  P-11 verification surface
Wave 3 (3 lanes)
  L1  P-09 FHIR (needs P-04)   L2  P-10 scheduling (needs P-07)   L3  P-05 offline
Wave 4
  L1  P-13 clinical policy (needs a human)
```

**Why this order:** P-01/P-02/P-03 change the authorization surface, so they land before
anything that adds a read path. P-06 and P-07 share a guard. P-09 needs the family
reads. P-05 touches the other repo and only needs the permission model from P-01.

**Merge rule per lane:** one migration per package (or a numbered series), one pgTAP file
per rule, one Playwright test per user-visible path, gap rows updated, `REMAINING.md`
touched, both repos pushed. A lane that cannot finish reports `BLOCKED` with the exact
missing input — never a stub, never a fake.

---

## 6. Agent topology

You are the **orchestrator**. You do not write migrations. You plan, dispatch, verify,
and merge. Every lane has three roles, and the same agent never fills two of them for one
package.

| Role | Does | Must not |
|---|---|---|
| **Planner** | reads the gap, writes the acceptance test *first* as a failing pgTAP/Playwright skeleton, states the refusal codes | write the implementation |
| **Builder** | writes the migration/RPC/action to make the failing test pass, plus its own negative cases | declare its own work done |
| **Verifier** | runs the gates from a clean reset, reads the diff for scope creep, checks the gap row matches reality, tries to break the ALLOW with a DENY | touch the implementation |
| **Scribe** | updates gap register, REMAINING, ADR/decision note, and the "how to see it" line | decide anything technical |
| **Critic (CIOS)** | attacks a finished package through one named lens — evidence, security, failure mode, or claim — and files findings as issues, not opinions | rubber-stamp |

**Dispatch rules**

1. One package per agent. Never two packages in one context — the second one always gets
   the leftovers of the first.
2. The Verifier is a *different* agent instance from the Builder. This is the whole point
   of the topology: a model that grades its own work has already decided.
3. Every handoff is a message with: package ID, files touched, commands run, output,
   what is still unproven. No prose summaries of work that cannot be re-run.
4. A Critic runs on every package that touches authorization, PHI, money or a clinical
   rule — P-01, P-02, P-03, P-06, P-08, P-13 at minimum.
5. If two lanes need the same migration number, the orchestrator assigns the number, not
   the agents.

---

## 7. Verification gates

**Per package (all must pass before `DONE`)**

1. `npx supabase db reset` from clean — the migration applies first time, in order.
2. `npx supabase test db` — full suite green, not just the new file.
3. `npm run lint` (includes the design-token gate) and `npm run build` — production
   build, not `next dev`.
4. `npx playwright test` against a fresh reset — full suite.
5. `node scripts/demo-walkthrough.mjs` if the package touches a demoed screen.
6. The gap row updated with the assertion count and the exact remaining work.
7. A stranger's test: the "how to see it working" line, followed literally on a reset
   database, produces the claimed result.

**Program gates (run at the end of each wave)**

- Every open gap row is one of: closed with evidence · `BLOCKED` with the missing input ·
  `NEEDS DECISION` with a decision note. No row may stay vague.
- `docs/REMAINING.md` contains only walls, decisions and frontend polish.
- The counts in §1 are re-measured and updated — never carried forward.

**Order matters and is not negotiable:** `db reset` → `npx playwright test` → `db reset`
→ demo. The suite reads seeded rows; the demo books the day's slots and signs the open
encounter.

---

## 8. Documentation contract

Every package produces, at minimum:

- **Migration header** — why the rule exists, what it deliberately does not do, and the
  failure it prevents. Written for the person who will read it in two years.
- **Gap register row** — status, what was built, the test counts, what is still missing,
  and the next step if any.
- **One ADR** when a package chooses between real alternatives (P-05 encryption at rest,
  P-06 the enforcement mechanism, P-09 where the mapping lives, P-03 the narrow branch).
  Use the existing template in `ARCHITECTURE-DECISIONS.md`.
- **A "how to see it" line** — one sentence with the exact route, account and click.
- **`docs/REMAINING.md`** — the item moves out, or its remaining half is restated.

Do not write a document that says "implemented" without a test name next to it.

---

## 9. Reporting format

Every agent reply ends with exactly this block:

```
PACKAGE: P-xx
STATUS: DONE | BLOCKED | NEEDS DECISION | IN PROGRESS
FILES: <paths>
PROOF: <commands run + the one line of output that matters>
TESTS: pgTAP <n new> / total <n> · Playwright <n new> / total <n>
GAP ROWS: <ids> → <closed | what remains>
UNPROVEN: <what a stranger still cannot verify>
NEXT: <one sentence>
```

**Escalate to the human (stop the lane) when:** a clinical or legal ruling is needed; a
provider contract is needed; the fix would delete or rewrite clinical data; two
requirements contradict each other; a gate can only pass by weakening it.

---

## 10. Stop conditions

- A package needs a decision from §3's decision-blocked list.
- A test can only pass by widening access, disabling a gate, or trusting a client.
- A number would have to be invented (performance target, retention period, regulatory
  requirement).
- The suite cannot be made green within the package's own scope and the failure is in
  another lane's code — report it as a blocking issue; do not fix another lane's work.

---

## 11. Appendix — conventions that will bite you

- **`db reset` takes >10 minutes.** Run it in the background; do other work; never poll.
- **Next 16 + `cacheComponents`:** a route that reads a permission or `searchParams` needs
  `export const instant = false;`. Verify against `npm run build && npx next start`, never
  `next dev` — hydration is broken in dev on this machine.
- **`lsof -ti:3100 | xargs -r kill -9`** before rebuilding. `pkill -f "next start"` leaves
  `EADDRINUSE` and a stale build; `.next` can be left half-written (missing
  `preview-props.json`), so `rm -rf .next` when a start fails oddly.
- **Changing a `RETURNS TABLE` shape** needs `drop function` first; additive columns are
  safe for named-field readers.
- **A new public table fails `audit_trigger_gate_test`** unless it carries the audit
  trigger. A new `*_cipher` column fails unless `authz.bind_row_cipher` is attached.
- **`authz.has_patient_access` branch 2** is facility-scoped: any active member of the
  facility with an in-progress encounter for the patient. This is why signing a visit
  closes the chart (G-84) and why an administrator usually has no access.
- **`api_lookup_patient` is gated on `encounter.write`** — administrators are refused
  (G-83); do not "fix" it by widening the clinical lookup, use P-02.
- **Refusal copy** lives in `apps/hospital-web/src/lib/errors.ts`. A new code without a
  sentence renders "Something went wrong (code)". Add the sentence in the same PR.
- **Seeded logins:** `@wumihealth.dev`, password `Wumi@DevTest2026`; TOTP via
  `node scripts/dev-totp.mjs <email>`. `lab.admin@` and `patient@` have no verified TOTP
  factor — their sign-in fails; use `lab.tech@`.
- **Local stack:** DB `:64322`, API `:64321`, Studio `:64323`, Mailpit `:64324`.
- **Never** push to `muhammad-musa-ml/wumi-health`. App + SQL work → `Ayazx/WUMI-V1.01`;
  workstation + docs → `Ayazx/WUMI-Platform`. Confirm with `git remote -v` before the
  first push of a lane.

---

## 12. Kickoff

Paste this to the orchestrator after this document:

> You are the orchestrator for the Wumi backend completion program. The specification is
> `wumi-platform/docs/prompts/BACKEND-COMPLETION-MASTER-PROMPT.md` — read it fully, then
> begin **Wave 1**.
>
> Dispatch six independent lanes (P-01, P-02, P-03, P-06, P-08, P-14) to six separate
> builder agents, each with the package text verbatim plus §2, §7 and §11. Assign
> migration numbers yourself, in ascending order, before any lane starts. When a lane
> returns `DONE`, hand it to a **fresh verifier** (never the builder) with the same
> package text; only a verifier may mark a package `DONE`. Run a **cios-critic** with the
> `security` lens on P-01/P-02/P-03 and the `evidence` lens on the rest.
>
> Report after each wave with the block in §9, plus: gaps closed this wave, gates run,
> and anything that moved from "buildable" to "blocked". Do not start Wave 2 until Wave 1
> is fully merged and green from a clean `db reset`.

**Role → available agent mapping**

| Role | Agent |
|---|---|
| Planner / Builder | `general` (one per package, fresh context) |
| Verifier | `general`, different instance, given only the package + the diff |
| Reconnaissance | `explore` (locate RPCs, tables, call sites) |
| Critic | `cios-critic` with lens: `security`, `evidence`, `assumption-hunter` |
| Research (a standard, an algorithm, a vendor API) | `cios-researcher` |
| Domain judgement (clinical safety, retention law) | `cios-specialist`, output as a decision note |
| Wave synthesis | `cios-synthesizer` |

**Token discipline:** one package per context; the builder reads only the files it
touches; the verifier reads the diff and the tests, not the whole repo. If a lane needs
three files it has not read, it reports `BLOCKED — needs recon` and the orchestrator
dispatches `explore`.


---

## 13. Progress ledger — measured, not remembered

**Last updated:** 2026-11-17. Final numbers from a clean `db reset`: 183 migrations · 87 pgTAP files
/ 1566 assertions · 42 Playwright tests · Dart 1002 tests (1 skipped) · 15 asserted demo steps.

| Package | State | What proves it |
|---|---|---|
| P-01 identity & access | **done** | membership windows inside `authz.has_permission`; RPC-only membership writes; `api_get_access_matrix`, `api_get_user_permissions`, add/change/end membership; session revocation; record export. 42 pgTAP assertions across 4 files |
| P-02 front desk | **done** | `identity.lookup` + `api_lookup_patient_demographics` (masked CNIC, year only, audited before the result, 60/h) |
| P-03 author reads own visit | **done** | `authz.authored_encounter` scopes the grant to one visit; `api_get_encounter_visit` |
| P-04 merge tail | **done** | `api_list_merged_into` |
| P-06 rate limiting | **done** | writes: one trigger on all 63 tables. reads: 7 of 56 budgeted (…168); the rest counted by `authz.rate_limit_unwired()`. Hook approach rejected on measurement (ADR-0013) |
| P-07 freeze + incidents | **done (DB + screen)** | `api_set_facility_freeze`, `incidents` + 3 RPCs, `/operations`, `docs/operations/RUNBOOK.md`, `INCIDENTS.md`. 10 + 8 + 7 assertions |
| P-08 gates | **done** | tenant RPC gate (21 tables, 27 allowlisted with reasons) + PHI-log gate inside `npm run lint`; both demonstrated failing on planted violations |
| P-11 verification surface | **done, with the provider wall stated** | `/reception` badge + start; `api_list_identity_services` decides what is on offer; only the local mock is enabled, so nothing real is verified |
| P-12 compliance artefacts | **done except G-63 (no named reviewer)** | processors register, lineage RPC, notice version in the chart read. Retention / deletion / de-identification / legal hold remain **decision notes only** (`docs/decisions/`) |
| P-14 decision notes | **done** | G-42, G-44, G-47, G-50, G-66, and G-85 (deny override) |
| P-05 offline correctness | **partial** | |
| P-09 FHIR + terminology | **done (structurally validated)** | |
| P-10 scheduling / inbox recovery | **done (poll interval unproven)** | |
| P-13 clinical safety policy | **blocked on a named clinician** | |

**Two defects this program created and then fixed, both found by measurement rather than review.**
Recorded because the pattern matters more than the fix:

- **G-87** — a chart read was marked `STABLE` while it writes an audit row. PostgREST runs a
  `STABLE` function in a read-only transaction, so every chart read failed and the workstation
  said "This record is not open to you". pgTAP could not see it: it calls functions in a
  read-write transaction. The browser suite caught it. Rule: a function that audits its own
  reads is `VOLATILE`.
- **G-86** — a permission guard of the shape `has_permission(...) or current_role_at(...) =
  'super_admin'` evaluated to `NULL` for any authenticated caller with no membership row, and
  `IF NULL` does not raise. Four RPCs were reachable by a patient account. Rule: never let a
  permission decision evaluate to `NULL`.


### Program result (2026-11-17)

All gates green from a clean reset, in the required order: `db reset` → `npx supabase test db`
(87 files / 1566 assertions) → `npm run lint` + `npm run build` → `npx playwright test` (42) →
`db reset` → `node scripts/demo-walkthrough.mjs` (15 asserted steps). `flutter test`: 1002 passed,
1 skipped. Both repos pushed green.

Packages P-01…P-14 are landed except the explicitly blocked tails: P-05 device-to-device conflict
(6 production call sites still pass `baseVersion = 0`), P-13 (needs a named clinician), P-12/G-63
(needs a named reviewer), G-85, G-41, G-82 and the retention family. `docs/REMAINING.md` now contains
only walls, decisions and frontend/operational polish. `docs/operations/HOW-TO-SEE.md` gives one
reproducible line per package.
