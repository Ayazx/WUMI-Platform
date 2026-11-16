# What remains

Ordered by what a person could pick up next, not by how loud the gap is. The
register in `constitution/13-ROADMAP/ARCHITECTURAL-GAPS.md` holds the detail and
the status of every `G-` item; this file is the short list, with the reason each
thing sits where it does.

Last measured 2026-11-15: 167 migrations · 78 pgTAP files / 1433 assertions ·
999 Dart tests (1 skipped) · 39 Playwright tests · 15 asserted demo screenshots.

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

> **Waves 1–2 of the backend program are landed** (2026-11-15): P-01 identity and access,
> P-02 front-desk identity, P-03 the author reads what they signed, P-04 the merge tail,
> P-06 the rate limiter, P-07 facility freeze + incidents (G-52/G-53/G-54), P-08 the two
> invariant gates, P-12 lineage, the processor register and the notice version in the chart
> read (G-45/G-46/G-49), and the P-07 operations desk (freeze, incidents), P-14 the five decision notes. Measured after it: **78 pgTAP files /
> 1433 assertions PASS** (baseline 60 / 1300), 4 new workstation screens or controls. Each
> closure is recorded in `ARCHITECTURAL-GAPS.md` with its assertion count.
>
> Wave 2 also closed **G-86**, which no test was written to find: `processors_notice_test`
> asserted a patient could not read the processor register, and it read every row. The cause
> was a permission guard evaluating to NULL (`false OR NULL`), which PL/pgSQL's `IF` does not
> treat as a refusal — four RPCs could be reached by any authenticated account with no current
> membership row. Fixed at the source plus an existence-leak in the incident RPCs.

1. **G-18 / G-30 / G-35 — rate limiting, read half.** Writes are covered by one trigger on
   all 63 tables (ADR-0013). Reads have no hook, so each asks for its own budget; **7 do**
   (chart read, clinical lookup, my-record/timeline/trends, code search, slot read). The
   remainder is *counted*: `authz.rate_limit_unwired()` reports 97 writing + 49 reading
   client-callable `api_*` — the writing 97 are already covered by the trigger, so the real
   queue is the 49. Wire them most expensive first (export, FHIR, summaries).
2. **G-06 — merge/unmerge, the last read path.** The pointer, the permission, the RPCs,
   family reads, the write refusal, the `/merge` desk and `api_list_merged_into` (the record's
   own list of what was merged into it) are built. What is left is the resolver in
   `api_get_clinician_summary` and `api_get_care_thread` — deliberately not done, because a
   family-wide summary would read a duplicate's rows under a consent never granted for them —
   and an undo control on `/merge`. The summary half needs a decision on family-level consent.
3. **G-12 — no staff-facing queue and no conflict detection.** The outbox is
   durable for four safe operations; nothing shows it. `outbox_entries` has no
   `user_id`/`organization_id`, so no desk can honestly show "your pending writes" until
   that column exists.



## Needs a decision, not more code

- **G-85 — an administrator can deny any permission to anyone, at any facility.**
  `api_admin_set_override` checks that a *grant* is a subset of the caller's own
  permissions; the *deny* branch has no such check, and deny wins. A global
  administrator can lock a facility's only administrator out of `staff.manage`
  with no way back from inside that facility. Found 2026-11-15 while measuring the
  super-admin blast radius. **Decision note written:** `docs/decisions/G-85-deny-override.md`
  — four options, recommendation (deny is super_admin-only and subset-checked), the six
  assertions that would prove it, and what each option costs. Unsigned: no code changed.
- **G-41 — how far a super-admin should reach.** Measured, not narrowed:
  `docs/security/SUPER-ADMIN-REACH.md` lists the 30 RPCs a global membership reaches
  across tenants and the 7 of 18 permissions it holds everywhere. Three proposals in
  §6, none implemented, each with a cost.
- **G-82 — a contraindicated interaction offers the same override picker as a
  major one.** Either contraindications get their own vocabulary (prescriber
  re-authorisation only) or the dispense is refused outright. Then enforce it in
  the RPC, not the picker. Clinical policy.
- **G-83 / G-28 — closed 2026-11-15.** A narrow `identity.lookup` permission and a
  demographics-only lookup; the clinical lookup is unchanged. Kept here only so the
  decision's shape is on record: the desk got a second, smaller door rather than a
  wider one.
- **G-66 — numeric observation values are plaintext.** Encrypting numbers costs
  range queries and trending; the decision is a product one, not a code one.
  → `decisions/G-66-numeric-observation-values.md` (recommends: keep plaintext, encrypt
  `patients` demographics first).
- **G-42 — retention.** Which period per record class, and what removes it. Needs
  legal input before a job can be written that deletes anything.
  → `decisions/G-42-retention.md` (recommends: policy table + dry run now, no destructive job).
- **G-50 — legal hold.** Nothing to honour it yet, so it must ship with G-42's dry run.
  → `decisions/G-50-legal-hold.md` (recommends: `legal_holds` table + one shared helper).
- **G-44 — deletion/anonymisation.** No erasure exists, and a hard delete is blocked by
  `RESTRICT` FKs on invoices and identity verifications.
  → `decisions/G-44-deletion-anonymisation.md` (recommends: request + dry run now, anonymise
  only after legal answers).
- **G-47 — de-identification for research.** Blocked on what a dataset may contain, not on code.
  → `decisions/G-47-de-identification.md` (recommends: versioned, per-dataset-salted snapshot).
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
