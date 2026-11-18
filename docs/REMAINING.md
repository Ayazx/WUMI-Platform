# What remains

**Last measured 2026-11-17, from a clean `db reset`:** 183 migrations · 87 pgTAP files / 1566 assertions
· 42 Playwright tests / 20 axe routes · Dart 1002 tests (1 skipped) · 15 asserted demo screenshots.
The authoritative gap status is `constitution/13-ROADMAP/ARCHITECTURAL-GAPS.md` §14. The one-line
"how to see it" for every package is in `docs/operations/HOW-TO-SEE.md`.

The backend-completion program's buildable packages have landed. What follows is **not** backend work
that an agent can finish unaided: each item is a wall, a decision, or frontend/operational polish.

## Needs a person, not more code

- **G-85 — who may DENY a permission.** `api_admin_set_override` subset-checks grants but not denies,
  and deny wins. A global admin can lock a facility's only admin out. Four options, a recommendation
  and the six proving assertions are in `docs/decisions/G-85-deny-override.md`. Unsigned, no code changed.
- **G-82 / P-13 — contraindication policy.** The database already hard-stops contraindicated dispenses
  (`dispense_test.sql` assertion 15); the stale premise was that the RPC accepts an override. The live
  defect is that `errors.ts` and `API-STANDARDS.md` promise an override path the RPC refuses. Needs a
  named clinical safety officer (G-68) to sign one of the two options in
  `docs/clinical/CONTRAINDICATION-POLICY.md`. Then enforce the chosen severity-specific refusal.
- **G-41 — super-admin reach.** Measured, not narrowed: `docs/security/SUPER-ADMIN-REACH.md` lists the
  30 RPCs a global membership reaches and 7 of 18 permissions it holds everywhere. Three proposals,
  none implemented.
- **G-63 — terminology reviewer.** Append-only review records and the `terminology.review` permission
  ship; no named clinical reviewer has been granted it.
- **Retention family.** G-42 retention, G-44 deletion/anonymisation, G-47 de-identification, G-50 legal
  hold, G-66 numeric observations in plaintext, each with a one-page note in `docs/decisions/`. Legal
  or product rulings, not code. The archive tier (G-48) is deliberately **not** retention.
- **Family-level consent (G-06 tail).** The merge pointer, RPCs, family reads and `/merge` desk ship.
  The resolver in the clinician summary/care thread is deliberately absent: a family-wide summary would
  read a duplicate's rows under a consent never granted for them. Needs a consent decision.
- **G-24 — Urdu/RTL on the workstation.** Mobile is localised; the web is English-only. Market decision.

## Walls — no code here moves them

- **G-07 NADRA.** `nadra.gov.pk` 403; `nishan.nadra.gov.pk` geo-fenced. Licence, sandbox, pricing,
  N-3 sub-tenancy answer, consent wording, legal review. Adapter ships `disabled`; registration does
  not depend on it (ADR-0010/0011).
- **G-15 WhatsApp.** Meta business verification, phone registration, template approvals; signature
  algorithm `[UNVERIFIED]`.
- **G-69…G-74 AI.** PHI-permitted provider with signed terms, evaluation dataset, named reviewer.
- **G-05 hosted PITR.** Local restore rehearsal PASS; hosted PITR unmeasured. A hosted project now
  exists for the demo, but no PITR drill has been run against it.
- **G-76 e2e required check.** Needs `WUMI_SCHEMA_TOKEN` + `WUMI_SCHEMA_REPO`.
- **G-31 CI PHI gate.** The script now fails closed, but CI needs the secret `WUMI_SCHEMA_REPO_TOKEN`
  to check out the sibling schema repo. Until it is created, CI fails rather than silently skipping SQL.
- **Branch protection** is not applied — needs repo admin.

## Frontend and operational polish (no backend rule change)

- Outbox status has an RPC but no staff desk (`docs/operations/HOW-TO-SEE.md`, G-12).
- Archive RPCs have no workstation screen; whole-graph archive and a scheduler are future work.
- The `/reception` badge shows provider and date; the verified-card visual treatment is polish.
- P-05: 6 production + 1 debug enqueue sites still pass `baseVersion = 0`; capturing a real version
  and proving a two-device conflict end to end is device work, not a database change. The guard and
  the dead-letter path are proven in isolation.
- Revisit every rate-limit ceiling after real traffic; all current numbers are unmeasured judgements.
- Replace the `[UNVERIFIED]` 30s inbox poll interval with a measured p95 (`docs/operations/PERFORMANCE.md`
  is still to be written).
- G-22: two deck slides still call billing and rails "future"; both ship. Regenerate those slides.

## Claims this product may not make yet

A ✅ anywhere in this repository means "works end to end on seeded data in one market, one currency,
one language, one facility archetype". Zero real clinics, zero paying customers, zero usability
sessions and zero screen-reader sessions. Accessibility has automated axe coverage, not a human
session; performance has no measured p95; FHIR has structural validation, not external conformance.

## Milestone 003 — offline synchronization (2026-11-17, in progress)

- **Device implementation**: team 05 produced patient-scoped baseVersion capture, same-device rebasing after accepted replay, restart-safe encrypted envelope, and 6 new Dart tests. Verified by chief: `flutter analyze` clean and `flutter test` 1008 passed in `hive/05-frontend` worktree. **Not integrated**: QA two-device test and security approval are still outstanding; the integration gate requires both.
- Server-side token movement (…0187), replay no-op skip and `staff_state_change` preservation are already integrated and pushed from directive 002.
- **Blocked on**: team 09's two-device test (`test/core/two_device_conflict_test.dart`, not produced) and team 08's `OUTBOX-REPLAY-SECURITY.md` verdict (not produced). Engineering blocker, not a founder decision.
- Dashboard Phase 2 remains unscheduled until this milestone is accepted.

### Milestone 003 accepted (2026-11-17) — residual honest gaps

QA and security independently APPROVED integration after a security REJECT was fixed (guard application proof, version-token ownership, deterministic patient resolution). Integrated in wumi-health. Still `[UNPROVEN]`: real handset/platform keystore backing, a joined Supabase+Dart two-device run (both layers tested separately), and the guard/target split-transaction race R1 in `OUTBOX-DB-CONCURRENCY.md` §5. ADR-0016 Phase 2 may now be scheduled as the next milestone.

### ADR-0016 Phase 2 accepted (2026-11-18)

Shared shell mounted once in `src/app/(shell)/layout.tsx`; 17 pages moved (the ADR said 16 but omitted `/outbox`), local Nav imports removed, receipt kept nav-free, facility switching clears patient context. QA and security APPROVED after two QA REJECT cycles (tautological refusal assertion, vacuous receipt test, dead multi-org branch, missing owner/receptionist cases) were fixed. Measured from clean reset: 91 pgTAP files / 1617 assertions, 55 Playwright tests (20 axe routes), lint/build green, website freeze PASS. Residuals: `perm_catalog` 300/hour can be exhausted by repeated local suite runs; facility data on some pages still uses `facilities.limit(1)` rather than the switched org (pre-existing, tracked).

### MASTER-006 cycle 1 (2026-11-18)

- R1 compare-and-set landed on six eligible RPCs; old overloads dropped; baseline persisted across
  process restart. **Residual**: never-synced device (`baseVersion=0`) still uses last-write-wins.
- `authz.can_admin_user` membership windows fixed (expired/future caller and target refused), with 6
  pgTAP assertions; the prior "has_permission validity window" entry was stale and is withdrawn.
- HIVE registry moved to its own database with append-only events, state machine, idempotency and
  reviewed-role gates; backup/restore and 6-way concurrency verified.
- QA and security re-reviews are in progress; no claim of acceptance until their decisions land.

### MASTER-006 cycle 2 — facility context (2026-11-18)

One server-derived selected facility now drives every data page and action; client-supplied
organization ids are ignored, and hidden org inputs are inert. Ported from `hive/05-frontend` onto
current main file-by-file because that worktree's branch base was stale (1031d41) — no stale branch
was merged. QA and security both APPROVED with named residuals.

Measured: lint clean, production build PASS, facility pure unit tests 7/7, Playwright **58 PASS**
from a clean reset. Residual, not hidden:
- id-keyed PHI routes (patient export, receipt, patient/chart, lab/pharmacy inboxes) still authorize by
  DB membership, NOT by the active facility. A multi-facility user can open another owned org's record
  by id. Not unauthorized tenant access; the selector is UX for those routes until their RPCs take an org.
- `api_get_clinician_worklist` still falls back to `ORDER BY facility_id LIMIT 1` when passed NULL; no
  app caller passes NULL now, but other callers could. Membership validity window is not checked in
  that fallback (rows remain own-user only).
- `perm_catalog` 300/hour can be exhausted by repeated page loads/actions; fail-closed `not_authorized`.


### MASTER-007 cycles 1–2 (2026-11-18)

- **Worklist scope fixed** (`wumi-health 0194`): explicit org is authoritative; NULL resolves only
  with exactly one valid active membership; multiple/zero/expired fail closed. The Flutter worklist
  now resolves one facility explicitly and asks for a choice when several exist, so no legitimate
  single-facility workflow regressed. Multi-facility mobile still has no picker — it fails with a
  sentence, which is honest but unfinished UX.
- **First measured p95 published** in `docs/operations/PERFORMANCE.md`: loopback floors
  p95 16 ms (c1) / 176 ms (c20) on the zero-write `api_list_specialties` endpoint; no clinical p95 yet.
- **Persistent supervisor** cycles in the HIVE registry: dispatch → rollover → restart without
  duplicate cycles verified with a controlled smoke task.
