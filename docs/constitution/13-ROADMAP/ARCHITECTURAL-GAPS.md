# Architectural Gaps Register

Doc ID: WUMI-RM-001 · v1.0 · Measured 2026-11-07. Severity: **S1** blocks a
paying facility · **S2** blocks scale or a claim we make · **S3** quality debt.

Every gap names evidence and the next concrete step. Nothing here is a wish.

## S1 — blocks a facility going live

| ID | Gap | Evidence | Next step |
|---|---|---|---|
| G-01 | Design system: tokens and coverage done, primitives partial | tokens + 3 primitives; all routes migrated 2026-11-08; still only 3 shared primitives | add `Table`, `Field`, `MoneyCell` as routes need them |
| ~~G-02~~ | ~~`/lab` and `/pharmacy` untested in a browser~~ **CLOSED 2026-11-12** | `tests/write-path.spec.ts`: two tests that sign in for real and drive the whole loop — clinician orders → lab claims → 4 results saved → step-up sign and release → the clinician's chart shows it; and pharmacist claims → acknowledges each gating interaction → dispenses, with the row leaving the inbox. Both self-contained (each creates its own order), 23 Playwright tests pass | — |
| ~~G-03~~ | ~~Pharmacy cannot dispense a blocked prescription~~ **CLOSED 2026-11-12** | the inbox renders each gating finding (`contraindicated`/`major`) with its pair, mechanism and action line, and a per-finding coded-reason picker bound to the dispense form by the `form` attribute. The action posts `[{finding_id, coded_reason}]` — the same vocabulary as the Flutter screen — and the RPC recomputes findings under its lock. A failed safety check renders as a refusal, never as "no findings". Proven by the pharmacy write-path test (2 findings acknowledged, dispense completes) | — |
| ~~G-04~~ | ~~No receipt or invoice print~~ **CLOSED 2026-11-12** | `/billing/[id]/receipt` renders the invoice as of its payments with a Print button and `@media print` that drops the nav; it says "Statement" until something is paid. Deliberately no receipts table. In the axe gate (14 routes). **Not verified: the printed output itself** — no PDF or paper render has been checked | check one printed page before a facility uses it |
| G-05 | Retention absent; **restore rehearsed locally 2026-11-11** | `scripts/rehearse_restore.sh` PASS: dump 1 s / restore 3 s / secrets re-created / counts match / ciphertexts decrypt. Findings: vault secrets are NOT in the dump, `pg_cron` is pinned to the `postgres` DB, restore noise is documented | retention table (legal); hosted PITR restore still unmeasured |
| G-06 | No patient merge / duplicate detection — **BUILT 2026-11-13, one read path left** | ADR-0012 implemented: `patients.merged_into/merged_at/merged_by/merge_reason`, `patient.merge` for facility administrators, `api_merge_patient` / `api_unmerge_patient`, `api_find_patient_for_merge`, a trigger refusing a new encounter on a merged record, and a `/merge` desk in the workstation. Nothing is re-parented, so `patient_ids()` returns the whole family and the encounter list and record use it (identifiers unioned too). The record page redirects to the survivor and names the id that was asked for. **Two measurements changed the design:** chart access was the wrong gate (the only role that may merge has none, so the RPC refused its own user), and `api_lookup_patient` refuses administrators (G-83), so the desk needed its own one-record lookup. Refused on purpose: two claimed accounts, a merge without a reason, a chain, a cross-facility join. 19 pgTAP assertions + 2 Playwright tests. **Not done:** clinician summary, care thread and the merge-side undo UI still read the id they are given; nothing surfaces which records were merged into a chart | resolver in the remaining read RPCs + a merged-children list on the record |
| G-07 | NADRA verification: **substrate built, provider blocked** | `identity_verifications` + 3 RPCs + provider registry (2026-11-11, 20 pgTAP); `nadra_nishan` ships `disabled` and refuses with `verification_unavailable` | licence + sandbox + N-3 sub-tenancy answer; see `07-INTEGRATIONS/NADRA-PROPOSAL-ASSESSMENT.md` §3 |
| ~~G-08~~ | ~~No CI in either repo~~ **CLOSED 2026-11-08** | both repos green on GitHub Actions: `wumi-health` 999 flutter tests + pgTAP from `db reset` (52/1218 at the time; 53/1238 after 2026-11-11); `wumi-platform` lint + production build. Runs `42459107802`, `42463196678` | branch protection still unapplied (repo admin) — see `11-RELEASE-AND-GOVERNANCE/CI-CD.md` §4 |
| ~~G-09~~ | ~~No secret scanning, no dependency audit~~ **CLOSED 2026-11-08** | gitleaks (full history) in both repos; `npm audit --omit=dev --audit-level=critical` = `found 0 vulnerabilities` | raise to high once a fix path exists for dev advisories |

## S2 — blocks scale or a product claim

| ID | Gap | Evidence | Next step |
|---|---|---|---|
| ~~G-10~~ | ~~Lab result entry missing in workstation~~ **CLOSED 2026-11-11** | `/lab/[orderId]`: order detail → analyte grid from `panel_components` → save through `api_upsert_result_observation` → sign and release through `publish_report` with the step-up password. Abnormal flagging stays in the database. Verified end to end in a browser run (4 results saved, report `final`) and the route is in the axe gate | — |
| G-11 | No rails payout/settlement | `rails_entries` accrues only; no periods | payout periods `invoiced`/`settled` + reconciliation report |
| G-12 | No staff-facing queue surface; no conflict detection | outbox is durable for 4 safe ops (backoff, dead-letter) but nothing shows pending writes on the desk | see G-26/G-27 and `02-ARCHITECTURE/OFFLINE-FIRST-ARCHITECTURE.md` §4 |
| G-13 | No AI gateway | absent; AI Constitution is design only | gateway skeleton + one non-clinical task (summarise a public guideline) as the proof |
| G-14 | No FHIR export | absent | map Patient/Encounter/Observation, validate in CI |
| G-15 | No WhatsApp | absent | after Meta verification (WA-01…WA-08) |
| G-16 | No claims/insurance | absent | ADR, then schema |
| G-17 | No procurement/inventory | absent | ADR, then schema |
| G-18 | No rate limiting on RPCs — **writes CLOSED 2026-11-15, reads remain** | one shared trigger `authz.rate_limit_write()` on all 63 public tables, bucket `db_write` 240/min per caller, skipped when `auth.uid()` is NULL; reads still unlimited and **counted**: `authz.rate_limit_unwired()` reports 94 writing + 50 reading `api_*` (measured 2026-11-15) | wire `authz.rate_limit` into the reading RPCs, highest-cost first (export, FHIR, summaries); the gate fails if the unwired list grows |
| G-19 | Session revocation — **CLOSED 2026-11-15** | `api_list_my_sessions()` + `api_revoke_user_sessions(user, session?)`; `/sessions` screen with per-device and "every other device"; 8 pgTAP assertions incl. three DENYs. Deleting `auth.sessions` cascades to `auth.refresh_tokens`; an already-issued access token stays valid until it expires, and the RPC's own response says so | nothing — the token-window limitation is stated in the UI, not hidden |

## S3 — quality debt

| ID | Gap | Evidence | Next step |
|---|---|---|---|
| G-20 | Performance budgets are intentions | no `Server-Timing`, no p95 measurement | instrument one RPC, then set numbers |
| ~~G-21~~ | ~~a11y coverage nearly complete~~ **CLOSED 2026-11-11** | axe gate on 13 routes incl. `/billing/[id]` against a seeded issued invoice (`b1000000-…-0001`); 14 a11y tests pass | keep adding a route in the PR that ships it |
| G-22 | Deck numbers stale vs code | deck lists billing/rails as future; both ship | regenerate the two slides after the design work |
| G-23 | Two UI stacks, one design language, no shared token artifact | mobile tokens in Dart, web has none | generate CSS vars from the Dart token file |
| G-24 | Urdu/RTL not exercised on the workstation | mobile has localization; web is English-only | decide scope, then implement |
| ~~G-25~~ | ~~No `provenance` write from the workstation~~ **CLOSED 2026-11-13 (DB-side, both clients)** | The register said "table exists, only mobile writes". **No client wrote it at all** — the only writer was `api_add_encounter_addendum`, so a released lab report had no provenance anywhere a clinician could read (`authz.audit_log` is unreachable by design). Two triggers now write it: a report going `final` (`RELEASE`, naming the technician who signed it) and an encounter being inserted (`CREATE`, naming its author). Triggers rather than RPC edits, so a future writer that forgets is still covered. Append-only, so only these two events — writing on every status change would bury the meaningful rows. 3 assertions | — |
| G-26 | Queued offline payloads are not encrypted at rest on the device | drift DB is plaintext; only 4 safe ops queued, but a stolen phone exposes them | SQLCipher or equivalent keyed from the device keystore |
| G-27 | No offline conflict detection | replay is last-write-wins; two devices editing one fact silently overwrite | version column + explicit resolution UI |
| G-28 | Reception lookup is clinician-only — **CLOSED 2026-11-15 (with G-83)** | `identity.lookup` + `api_lookup_patient_demographics`; the clinical `api_lookup_patient` is unchanged and still refuses the desk | nothing |
| ~~G-29~~ | ~~Raw refusal codes rendered on some screens~~ **CLOSED 2026-11-12** | every banner render site now goes through `refusal()` — `/billing`, `/billing/[id]`, `/schedule`, `/lab`, `/lab/[orderId]`, `/pharmacy`, `/queue`, `/reception`. A grep for a bare `{sp.err}` or `error?.message` in a render site returns nothing | keep it that way: no screen prints a bare code |

## How this register is maintained

A gap is closed only by a merged change with evidence in the PR. Removing a row
without evidence is how a register becomes fiction. New gaps are added in the
same PR that discovers them.

## Security and privacy gaps (G-30…G-54)

Added with the security constitution set. Detail lives in
`08-SECURITY-AND-PRIVACY/`; severity here matches the risk register.

| ID | Gap | Sev | Fix |
|---|---|---|---|
| G-30 | No platform-wide rate limiting — **writes CLOSED 2026-11-15, reads remain** | see G-18; ADR-0013 records why PostgREST's `pgrst.db_pre_request` hook was rejected (measured: setting accepted, config reloaded, container restarted, hook never fired) | same as G-18 |
| G-31 | No automated PHI-in-logs check — **CLOSED 2026-11-15** | `apps/hospital-web/scripts/check-phi-logs.mjs` runs inside `npm run lint`, scans 203 files (src + migrations), exits 1 with file:line; demonstrated failing on planted TS and SQL violations, then passing. Rule stated in `docs/security/LOG-HYGIENE.md` | nothing |
| ~~G-32~~ | ~~No idempotency key on `api_record_payment`~~ **CLOSED 2026-11-11** | `payments.idempotency_key` unique per org; replay returns the original result with no second row, balance move or rails take; reused key with different amount raises `idempotency_key_reused`. 9 pgTAP assertions | callers must start sending a key (G-78) |
| G-33 | No time-bound role (locum, agency staff) — **CLOSED 2026-11-15** | `facility_memberships.valid_from/valid_until`, enforced **inside** `authz.has_permission` itself so all 29 RLS policies honour it unrewritten; a daily sweep MOVES an expired row to `membership_history` (the fact they worked here is closed, not deleted); 8 pgTAP assertions | nothing |
| G-34 | No periodic access-review artefact — **CLOSED 2026-11-15** | `wumi-platform/scripts/access_review.sql` prints every membership with window, effectiveness and last audit activity, plus the two lists a reviewer must read (expired-but-not-swept, permanent); procedure in `docs/operations/ACCESS-REVIEW.md`. It is a procedure, not an automated control, and the doc says so | nothing |
| G-35 | Rate limiting is per-feature, not platform-wide — **writes CLOSED 2026-11-15, reads remain** | see G-18 / ADR-0013 | same as G-18 |
| G-36 | No "who can do what" view — **CLOSED 2026-11-15** | `api_get_access_matrix(facility)` (role × permission) and `api_get_user_permissions(user, facility)` (deny-wins, with `source` naming which grant or override decided); 16 pgTAP assertions | no screen renders it yet — that is frontend polish |
| G-37 | No schema gate against a cross-facility RPC missing `p_organization_id` — **CLOSED 2026-11-15** | `supabase/tests/tenant_rpc_gate_test.sql` derives the 21 tenant-scoped tables from `pg_attribute`, scans every `public.api_*` for writes against them, allow-lists 27 with a mandatory reason, and fails if an entry stops being necessary. It caught two of this session's own new RPCs, which is the proof it works | the scan is keyword-based: a write inside a helper or `EXECUTE format(...)` is invisible, stated in the file header |
| G-38 | Membership writes are policy-governed, not RPC-governed — **CLOSED 2026-11-15** | `api_add_membership` / `api_change_membership_role` / `api_end_membership`; the INSERT/UPDATE/DELETE policies are **gone**, so a client cannot write a role; `authz.is_known_role` + a CHECK constraint means `'nursee'` is no longer a legal role; self-escalation and `super_admin` grants refused; the table now carries the audit trigger it never had | nothing |
| G-39 | No cross-tenant read report | Medium | monthly query + review |
| G-40 | No per-tenant key separation | High | envelope encryption (E-06) |
| G-41 | Super-admin blast radius unbounded — **MEASURED 2026-11-15, not narrowed** | `docs/security/SUPER-ADMIN-REACH.md` lists every RPC a global membership reaches across tenants, derived from the catalog; session revocation was narrowed in the same package (a super-admin now needs a facility in common with the target) | narrowing the rest is a product decision with a cost per RPC; the doc proposes three options |
| G-42 | No retention policy | Critical | legal input, then a job with dry-run |
| G-43 | No export/portability path — **CLOSED 2026-11-15** | `api_export_patient_record` returns one JSON bundle (demographics, identifiers, encounters, observations, orders, prescriptions, invoices, consents, accepted notice version) through the **same gate as the chart**, family-wide so a merged duplicate is included, audited as action `EXPORT`; `GET /api/patients/[id]/export` streams it as a file. 8 pgTAP assertions incl. "no `_cipher` reaches the file" | this is portability, not FHIR — G-14 owns that |
| G-44 | No deletion/anonymisation workflow | High | request → review → audited job |
| G-45 | Accepted notice version not visible to the patient | Low | show `pdpb_consents` history |
| G-46 | No processor register | High | register + per-release review |
| G-47 | No de-identification → research blocked | High | de-identification pipeline |
| G-48 | No archive tier for old encounters | Medium | partitioning + archive job |
| G-49 | No data lineage for derived data | Medium | lineage record per export/dataset |
| G-50 | No legal-hold mechanism | High | hold flag honoured by the retention job |
| G-51 | Operational logs have no owner (they do not exist) | Medium | with OBS §3 |
| G-52 | No kill switch to freeze writes per facility | High | admin flag checked in write RPCs |
| G-53 | No on-call or alerting | High | with OBS §3 |
| G-54 | No incident log store | Medium | incidents table or a linked doc |
| E-06…E-12 | Encryption weaknesses (single DEK, no rotation, no KMS, plaintext envelope, local TLS, no plaintext-column gate) | High | `08-SECURITY-AND-PRIVACY/ENCRYPTION.md` §5 |
| E-07 | Ciphertext row binding: **closed for all 18 columns (2026-11-12)** | bound envelope (`wumi1.<tag>.`), write-boundary trigger refuses a ciphertext whose tag names another patient/type, `decrypt_phi` strips the tag so all 58 readers are unchanged; 7 pgTAP assertions incl. the swap attempt | backfill the 166 legacy rows (G-79) |

## Reliability and clinical gaps (G-55…G-68)

| ID | Gap | Sev | Fix |
|---|---|---|---|
| ~~G-55~~ | ~~No retry/backoff or reachability message on sign-in or reads~~ **CLOSED 2026-11-13 (message + state; no auto-retry)** | Measured with the API gateway stopped: `/queue` redirected to `/login`, so every desk was told it was signed out and the next thing they tried was re-entering a password that could not work. Middleware now distinguishes a dead server from a signed-out user (`isUnreachable`) and serves a static `/unavailable` that says nothing was lost and the session still exists; the same cookie walked straight back to `/queue` when the server returned. Every refusal that is a transport failure renders as "cannot reach the server", not "Something went wrong". **No automatic retry, on purpose**: supabase-js posts every RPC, so retrying at the client would re-submit writes that have no idempotency key — only payments do. 3 unit tests on the mapping + an axe pass on the new screen; the outage itself was verified by hand, not in CI | — |
| G-56 | Slot conflict offers no next-free-slot recovery | Medium | inline alternative slots |
| G-58 | Claimed-inbox refresh is manual | Low | poll or revalidate after refusal |
| ~~G-59~~ | ~~Expired step-up forces a page reload, losing entered values~~ **CORRECTED 2026-11-13** | There is no step-up window to expire: `publish_report` and `api_dispense_medication` verify the caller's own password per mutation and raise `reauth_required`, and the values they act on are saved by a separate form first — so a refused signature loses nothing but the password field. Measured in a browser: a wrong password on Sign and release re-renders with the grid intact. **The real defect was the message**: `reauth_required` and 33 other codes had no sentence, so a wrong password read "Something went wrong (reauth_required)" — a system failure, not a refused password. `src/lib/errors.ts` now carries a sentence for every code the workstation's 35 RPCs can raise (verified by scanning the migrations, 34 codes + `reauth_required` / `step_up_required` / `reason_required` from the authz helpers). Copy is hand-maintained and cross-repo, so there is no automated gate — a new RPC code still falls back to the code alone | — |
| G-60 | No ValueSet/CodeSystem artifacts for FHIR | High | terminology packaging |
| G-61 | No terminology version pinned per record | Medium | `code_system_version` on coded rows |
| G-62 | No synonym/alias search across systems | Low | search index over `codes` |
| G-63 | No clinical review process for code-set change | High | named reviewer + PR gate |
| G-64 | Unmapped units rejected but not reported | Low | report + queue |
| ~~G-65~~ | ~~No optimistic lock on `encounters`~~ **CLOSED 2026-11-13** | `api_save_encounter` takes `p_expected_updated_at`; the UPDATE only matches that version and a miss raises `encounter_conflict`. `api_list_patient_encounters` now returns the version it read, and the workstation sends it. The parameter is optional so the Flutter app still works — **it must be taught to send it** or it keeps last-write-wins. 4 pgTAP assertions + a two-session Playwright test. Found on the way: the Save-encounter form never posted `encounterId`, so every save minted a NEW encounter instead of updating the open draft | teach the app to send the version |
| G-66 | Numeric observation values are plaintext | High | E-10 decision |
| ~~G-67~~ | ~~No check that a result analyte belongs to the ordered panel~~ **CLOSED 2026-11-12** | `trg_observations_analyte_in_panel` refuses a coded observation whose LOINC is not a `panel_components` row of the order's panel (`analyte_not_in_panel`). A trigger, not an RPC check, so it holds for every writer. Two deliberate non-rules: an order with no panel map accepts any code, and an uncoded free-text line is untouched. 4 pgTAP assertions | — |
| G-68 | No clinical safety officer or review cadence | High | name one; quarterly hazard review |

## AI gaps (G-69…G-74)

| ID | Gap | Sev |
|---|---|---|
| G-69 | No AI gateway, prompt registry, or metering | S2 |
| G-70 | No provider with signed PHI terms | S2 |
| G-71 | No evaluation dataset, harness, or named reviewer | S2 |
| G-72 | No draft/signed UI distinction for generated text | S1 (blocks any clinical AI) |
| G-73 | No cost/rate budget per facility | S2 |
| G-74 | No de-identification, so research engine cannot use Wumi data | S2 |
| ~~G-75~~ | ~~No enforced design-token rule~~ **CLOSED 2026-11-13** | `apps/hospital-web/scripts/check-tokens.mjs` runs as part of `npm run lint`, so it is a blocking CI step, and it refuses any Tailwind palette shade (`red-300`, `emerald-950`) or hex colour in `src/` outside `globals.css`. Writing it found three real violations that had been sitting there: the two sign-in error banners were `red-900/950/300` and the paid invoice badge was `emerald-950/300` — both now use the `danger`/`success` tokens. Verified both ways: a planted `text-red-300` fails the gate, a clean tree passes | — |
| ~~G-78~~ | ~~Callers do not yet send a payment idempotency key~~ **CLOSED 2026-11-13 (nothing left to teach)** | The workstation renders `crypto.randomUUID()` into each payment form, and the submit is hydration-gated and disabled while in flight, so a double-click cannot reach the RPC. **The Flutter app has no payment surface at all** — grep for `api_record_payment` across `lib/`, `test/` and `integration_test/` returns nothing — so "the app still sends none" was describing a caller that does not exist. A browser-level replay test would be theatre: the key is minted per rendered intent, so resubmitting that form is a new intent, and the RPC's replay behaviour (same key → original result; same key + different amount → `idempotency_key_reused`) is already covered by pgTAP. **When a mobile payment screen is built it must mint a key the same way** | — |
| ~~G-79~~ | ~~17 of 18 `*_cipher` columns are unbound~~ **CLOSED 2026-11-12** | `authz.bind_row_cipher(column)` tags `<table>\|<row id>\|<column>`; 18 triggers cover all 18 columns. `scripts/backfill_phi_binding.sql` binds legacy rows in place (dry_run / apply). Measured after backfill: **32 of 32 ciphertext rows bound, zero unbound columns**. The report was overstating the gap because it counted NULL ciphers as unbound — fixed, and pgTAP 6-7 now prove the backfill on a genuinely unbound row | backfill must be run against the hosted database in its own window |
| G-83 | The front desk cannot look a patient up | S2 — `api_lookup_patient` is gated on `encounter.write` (Rule 2), so `clinic.admin@` and `hospital.admin@` are refused at Reception and only a clinician or nurse can find a patient by CNIC. Found 2026-11-12 writing the demo runbook | **policy decision**: either a front-desk role gets a narrow lookup permission (identity + demographics, no clinical read, still audited), or Reception is documented as a clinician surface. Do not widen the gate without deciding which |
| G-82 | A contraindicated interaction offers the same override picker as a major one | S1 — the panel prints "Do not dispense together…" and then offers "Benefit outweighs the risk", and the RPC accepts any non-blank code. Clinically a contraindication is not made safe by monitoring (D6-41's own reasoning). Found 2026-11-12 while screenshotting the new safety panel | **policy decision**: either the coded reasons for `contraindicated` differ (e.g. prescriber re-authorisation only) or the dispense is refused outright. Then enforce server-side, not in the picker |
| G-77 | No surface calls the verification RPCs | S3 — the substrate is tested but no workstation or app screen starts or shows a verification | reception "Verify identity" action + honest status badge |
| ~~G-80~~ | ~~A released result from another organisation is invisible to the ordering clinician~~ **CLOSED 2026-11-12** | `authz.ordered_by_caller` / `authz.ordered_by_report` define the treatment relationship once: the clinician who placed the order reads that order's report **and the values inside it** — the analytes were still filtered out by the lab's `organization_id` after the report itself was admitted. Both call sites take the rule beside consent, so nothing else widens. 8 pgTAP assertions incl. two negatives | — |
| G-81 | A click that lands before hydration is silently dropped | **MITIGATED 2026-11-12** — `components/ui/submit-button.tsx` disables every action submit until React can handle it (14 buttons across 8 screens, plus both sign-in forms). Consequence, stated in the file: the workstation now requires JavaScript; its no-JS fallback is gone, deliberately. Verified by the write-path tests, which would fail on a dropped submit | audit any future form for the primitive |
| G-76 | e2e is not a required check | S2 — the Supabase+Playwright workflow needs `WUMI_SCHEMA_TOKEN` + `WUMI_SCHEMA_REPO`; until then 23 tests run nightly/manual only | create the token, then add the job to required checks |
| G-84 | The clinician who signed a visit can no longer read the note they wrote | S2 — chart access comes from an open treatment relationship (`authz.has_patient_access` branch 2), and signing ends it: after "Sign and close encounter" the patient record answers "nothing on this patient is visible to you right now". That is correct for a colleague and wrong for the author — and there is no addendum path either. A branch that lets the author read their own signed work is patient-wide unless it is narrowed per category, so it needs a scoped design and an ADR, not a blanket widen | ADR + scoped author-read branch |
| G-85 | `api_admin_set_override` can DENY any permission to any user, at any facility | S2 — found 2026-11-15 measuring the super-admin blast radius (`docs/security/SUPER-ADMIN-REACH.md` §5). The RPC checks that a `grant` is a subset of the caller's own permissions, but the `deny` branch has no such check — and deny wins in `authz.has_permission`, so a global administrator can lock a facility's only administrator out of `staff.manage` and nobody there can undo it | **policy decision**: either deny requires the same subset check (you may only deny what you hold), or deny is restricted to `super_admin` and recorded as a break-glass act. Do not fix by widening: the refusal has to name which rule applies |
