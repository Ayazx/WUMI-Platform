# What remains

Ordered by what a person could pick up next, not by how loud the gap is. The
register in `constitution/13-ROADMAP/ARCHITECTURAL-GAPS.md` holds the detail and
the status of every `G-` item; this file is the short list, with the reason each
thing sits where it does.

Last measured 2026-11-12: 141 migrations · 57 pgTAP files / 1270 assertions ·
999 Dart tests (1 skipped) · 24 Playwright tests · 14 asserted demo screenshots.

## Buildable now — in the order I would do them

1. **G-67 — a result analyte need not belong to the ordered panel.** The RPC
   accepts any LOINC code, so a report can carry an analyte nobody ordered. Small,
   and it is a clinical-integrity rule that belongs in the database.
2. **G-59 — an expired step-up forces a page reload**, losing the entered values.
   Demo-visible friction; the fix is an inline password re-prompt.
3. **G-55 — no retry/backoff or reachability message.** A dropped connection on
   sign-in or a read renders a refusal that reads like a permission error.
4. **G-65 — no optimistic lock on `encounters`.** Two clinicians editing one
   encounter silently overwrite each other. `version` column + conflict UI.
5. **G-06 — merge/unmerge.** ADR first, code second: identity is the most
   expensive thing to get wrong, and ADR-0010 constrains what a merge may do.
6. **G-12 — no staff-facing queue and no conflict detection.** The outbox is
   durable for four safe operations; nothing shows it.
7. **G-25 — the workstation never writes `provenance`.** Only mobile does.
8. **G-78 — the app still sends no payment idempotency key.** The workstation does.
9. **G-75 — no enforced design-token rule.** A grep gate in CI would stop hex
   literals re-entering routes.

## Needs a decision, not more code

- **G-82 — a contraindicated interaction offers the same override picker as a
  major one.** Either contraindications get their own vocabulary (prescriber
  re-authorisation only) or the dispense is refused outright. Then enforce it in
  the RPC, not the picker. Clinical policy.
- **G-83 / G-28 — the front desk cannot look a patient up.** `api_lookup_patient`
  is gated on `encounter.write`. Either a narrow front-desk identity permission
  (demographics only, audited) or Reception stays a clinician surface.
- **G-66 — numeric observation values are plaintext.** Encrypting numbers costs
  range queries and trending; the decision is a product one, not a code one.
- **G-42 / G-50 — retention and legal hold.** Both need legal input before a job
  can be written that deletes anything.
- **G-24 — Urdu/RTL on the workstation.** Mobile is localised; the web is
  English-only. Whether the web needs it is a market decision.
- **G-22 — the pitch deck still calls billing and rails "future"; both ship.**
  Regenerate two slides.

## Walls — no code here will move them

- **G-07 NADRA.** `nadra.gov.pk` returns 403 and `nishan.nadra.gov.pk` is
  geo-fenced. Needs a licence, a sandbox, pricing, an answer on N-3 sub-tenancy,
  consent wording and legal review. The adapter ships `disabled`; registration
  does not depend on it (ADR-0010/0011).
- **G-05 hosted restore.** Rehearsed locally (`scripts/rehearse_restore.sh`, PASS).
  PITR on a hosted project cannot be measured without hosted credentials.
- **G-15 WhatsApp.** Meta business verification, phone registration, template
  approvals; the signature algorithm is still `[UNVERIFIED]`.
- **G-69…G-74 AI.** Needs a PHI-permitted provider with signed terms, an
  evaluation dataset, and a named clinical reviewer.
- **G-76 e2e is not a required check.** Needs `WUMI_SCHEMA_TOKEN` +
  `WUMI_SCHEMA_REPO`; until then 24 tests run nightly and manually.
- **Branch protection** is not applied — needs repo admin.

## Claims this product may not make yet

- **Usability:** zero sessions. The protocol is written; no participant has run it.
  Everything is "designed for", never "found usable".
- **Accessibility:** automated axe only, on 15 routes. No screen-reader session, no
  keyboard-only session, no user with a disability.
- **Performance:** no p95, no `Server-Timing`, no budget measured (G-20).
- **Printing:** the receipt renders and prints from a browser; no printed page has
  been checked (G-04).
