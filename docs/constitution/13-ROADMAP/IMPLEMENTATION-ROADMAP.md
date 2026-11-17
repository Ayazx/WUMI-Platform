# Implementation Roadmap

Doc ID: WUMI-RM-002 · v1.1 · Ordered by what unblocks a paying facility, not by
what is interesting. Gap ids refer to `ARCHITECTURAL-GAPS.md`.

## Phase 0 — Make the claim true (2 slices)

The workstation is the visible product and has no design system. Nothing else
matters to a demo until this is fixed.

1. ~~**G-01 tokens + primitives.**~~ Done 2026-11-07: CSS custom properties in
   `globals.css`, `Button`, `Banner`, `StatusBadge`, `/queue` and `Nav`
   migrated, focus ring and reduced-motion added. Verified by build + 7 passing
   e2e tests + computed-style probe.
2. **G-01 restyle, one route per PR.** `/reception` (replace the JSON dump with a
   result card) → `/patients/[id]` → `/billing` → `/billing/[id]` → `/rails` →
   `/lab` → `/pharmacy` → `/schedule` → `/worklist` → `/`. Acceptance: each route
   has loading, empty, error states and an axe pass.

## Phase 1 — Close the clinical loop (3 slices)

3. **G-10 lab result entry.** Claim → enter values → sign. Uses existing
   `api_get_or_create_lab_diagnostic_report` / `api_upsert_result_observation`.
   Acceptance: an unsigned result is shown provisional everywhere; signing is
   audited; a bad unit is rejected.
4. **G-03 pharmacy ack payload.** Port the per-interaction acknowledgement shape
   from the Flutter app so a blocked prescription can be dispensed with a
   recorded reason. Acceptance: pgTAP asserts refusal without ack and success
   with ack + non-empty reason.
5. **G-04 receipts.** Printable receipt per payment. Acceptance: an issued
   invoice with two payments produces two receipts whose amounts sum to the paid
   total.

## Phase 2 — Make it operable (2 slices)

6. **G-08/G-09 CI.** One workflow per repo: build, lint, analyze, `supabase test
   db`, Playwright, secret scan, dependency audit. Acceptance: a red build blocks
   merge.
7. **G-02 e2e for the remaining routes** + a11y (G-21). Per-role storage states.

## Phase 3 — Money completeness (2 slices)

8. **G-11 rails settlement.** Payout periods, `invoiced` vs `settled`,
   reconciliation report against `payments`. Acceptance: a mismatch report that
   is zero on seeded data and non-zero when one payment is removed.
9. **G-19 session revocation + staff admin.** Acceptance: revoking a session
   takes effect on the next request without deleting the membership.

## Phase 4 — Durability (2 slices)

10. **G-26/G-27 offline hardening.** Encrypt the drift queue from the device
    keystore; add a version column and an explicit conflict-resolution path.
    Acceptance: a queued payload is unreadable from a filesystem copy of the
    database; a two-device edit produces a visible conflict, not a silent
    overwrite.
11. **G-05 retention + rehearsed restore.** Acceptance: a restore into a scratch
    database is performed and timed, with RTO/RPO recorded.

## Phase 5 — AI, one proof at a time

12. **G-13 gateway skeleton** with prompt registry, schema validation, metering,
    audit. First task is deliberately non-clinical (summarise a public
    guideline) so the plumbing is proven without a safety claim.
13. Clinical tasks only after `06-ARTIFICIAL-INTELLIGENCE/EVALUATION-FRAMEWORK.md`
    has numbers per task and the draft-until-signed UI exists.

## Phase 6 — Interoperability and integrations

14. **G-14 FHIR export** (Patient, Encounter, Observation) validated in CI.
15. **G-07 NADRA** — substrate done 2026-11-11 (`identity_verifications`, three
    RPCs, provider registry disabled by default, 20 pgTAP assertions). The
    remaining work is contractual, not engineering: licence, sandbox, and the
    sub-tenancy answer (assessment N-3). Do not build an HTTP adapter before the
    service set is confirmed — the proposal's catalogue was not corroborated.
    Next engineering step after that is G-77 (a surface that calls the RPCs).
16. **G-15 WhatsApp** — after Meta business verification; appointment
    confirmation only after the scheduling RPC succeeds (WA-03).
17. **G-16/G-17 claims and inventory** — ADR first.

## Standing constraints for every phase

- Schema changes live in `wumi-health/supabase/migrations/` (ADR-0003).
- Every new rule ships a pgTAP assertion of both success and refusal.
- Every slice is exercised against the local stack before it is called done.
- No number enters a deck that a query cannot reproduce.
- Deck slides that describe billing/rails as future must be regenerated (G-22).

## What this roadmap deliberately excludes

Multi-tenant SaaS billing, a mobile web client, a second database, a
microservice split, and a design refresh of the marketing site. Each is a
distraction from a facility being able to run a day on Wumi.

## Addendum — milestone 003 status (2026-11-17)

**ACCEPTED 2026-11-17.** Device-side `baseVersion` capture, same-device rebasing, guard application
proof (…0189), production-callback tests and two-device replay tests landed in wumi-health. QA and
security independently APPROVED after one REJECT cycle. Clean reset + 90 pgTAP files / 1606 assertions,
Flutter 1013 tests, analyze clean. Residual [UNPROVEN]: real handset/keystore, joined Supabase+Dart
E2E, guard/target split race R1.

**ADR-0016 Phase 2 ACCEPTED 2026-11-18.** Shared shell mounted once; 17 pages migrated off local Nav;
receipt nav-free; facility switch clears patient context. QA/security APPROVED after two REJECT cycles.
Clean reset + 91 pgTAP files / 1617 assertions, 55 Playwright tests, lint/build green, website freeze PASS.
Next milestone: choose the highest-value item from REMAINING (G-85 decision, p95 measurement, or the
facility data-source mismatch now visible in the shell).
