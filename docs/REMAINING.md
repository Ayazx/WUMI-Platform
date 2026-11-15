# What remains

Ordered by what a person could pick up next, not by how loud the gap is. The
register in `constitution/13-ROADMAP/ARCHITECTURAL-GAPS.md` holds the detail and
the status of every `G-` item; this file is the short list, with the reason each
thing sits where it does.

Last measured 2026-11-13: 150 migrations · 60 pgTAP files / 1300 assertions ·
999 Dart tests (1 skipped) · 32 Playwright tests · 15 asserted demo screenshots.

Done since the first draft of this list: **G-25** — no client wrote `provenance` at
all (the register said "only mobile does"); releasing a report and creating a visit now
leave a row naming the person who did it. **G-78** turned out to have nothing left —
the Flutter app has no payment surface, so "the app still sends no key" described a
caller that does not exist. **G-75** — `npm run lint` now fails on a
Tailwind palette shade or a hex colour anywhere in `src/` outside `globals.css`; it
found three real violations (both sign-in error banners, the paid invoice badge).
**G-55** — a stopped API used to send
every desk to the sign-in page, where their correct password could not work; there is
now a `/unavailable` screen and every transport failure reads as "cannot reach the
server". No auto-retry, deliberately: the client posts every RPC and only payments
carry an idempotency key. **G-59** was wrong as written (there is no
step-up window to expire; a refused signature loses nothing but the password field) —
what was actually broken was that 34 refusal codes had no sentence, so a wrong password
read "Something went wrong (reauth_required)". Every code the workstation's RPCs can
raise now has one. **G-67** (a result analyte must belong to
the ordered panel), **G-65** (optimistic lock on encounters), and the two things
that came out of walking the demo: a visit could never be **signed** from the
workstation (the action existed, no screen called it), and the Save form never
posted `encounterId`, so every save minted a new empty encounter.

> **The backend-completion program is specified** in
> `docs/prompts/BACKEND-COMPLETION-MASTER-PROMPT.md`: 14 work packages, four waves, the
> agent topology and the acceptance gates. The list below is the human-sized version.

## Buildable now — in the order I would do them

1. **G-06 — merge/unmerge.** Built end to end (ADR-0012): the pointer, the permission,
   the RPCs, family reads, the write refusal, and a `/merge` desk. What is left is the
   resolver in the read RPCs that still take an id at face value (clinician summary, care
   thread) and a list on the record of what was merged into it.
2. **G-12 — no staff-facing queue and no conflict detection.** The outbox is
   durable for four safe operations; nothing shows it.



## Needs a decision, not more code

- **G-84 — the author cannot read the note they signed.** Access comes from the
  open treatment relationship, which signing ends, so the record closes to the
  person who wrote it. Correct for a colleague, wrong for the author, and there is
  no addendum path. The branch that would fix it is patient-wide unless it is
  narrowed per category — a design decision plus an ADR, not a widen.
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
