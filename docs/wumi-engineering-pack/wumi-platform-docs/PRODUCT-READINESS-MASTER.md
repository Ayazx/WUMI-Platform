# Product Readiness Master Document

**Doc ID:** MASTER-008 · **Owner:** 01-chief · **Date:** 2026-11-18
**Instruction:** HIVE-00 founder instruction `1208ff0a-447d-412f-9b25-5f586d5b00ca`
**Status:** Discovery complete. Independent QA and security reviews returned REJECT FOR INTEGRATION (2026-11-18); findings remediated 2026-11-19. Final re-review and founder review still pending — this document is NOT accepted.

---

## 1. Repository discovery

| # | Repo (remote) | Local path | Default branch | HEAD commit | Scope |
|---|---|---|---|---|---|
| 1 | `Ayazx/WUMI-V1.01` | `/Users/mac/Founder-OS/WUMI/wumi-health` | `main` | `1bd787240b4a5f24825bb1f41ea0c79ac70b40f4` | Mobile app (Flutter) + Supabase SQL migrations + pgTAP tests |
| 2 | `Ayazx/WUMI-Platform` | `/Users/mac/Founder-OS/WUMI/wumi-platform` | `main` | `5b3a40df06d5f23e74c005344037dbf9f647a0b3` | Workstation (Next.js hospital-web) + constitution/docs + ADRs |
| 3 | `Ayazx/wumi-health-launchpad` | `/Users/mac/Founder-OS/WUMI/wumi-health-launchpad` | `main` | `6ba69827ed8a09ce7eef5f1a126807e67d2540d9` | Frozen public marketing site (wumihealth.com) — OUT OF SCOPE for changes |

**Boundary:** The public website (repo 3) is FROZEN per constitution. No existing page, nav, token, or visual identity may be modified. New product pages require separate scoping. Desktop Wumi research directory (`~/Founder-OS/WUMI`) is read-only.

---

## 2. Unified architecture

### 2.1 Services and entry points

| Layer | Repo | Path | Evidence |
|---|---|---|---|
| Mobile app | wumi-health | `lib/main.dart` (entry), `lib/core/routing/app_router.dart` | Dart/Flutter, Supabase client |
| Workstation web | wumi-platform | `apps/hospital-web/src/app/` (Next.js App Router) | 17 routes under `(shell)` group + receipt outside |
| Database | wumi-health | `supabase/migrations/` (192 files, head `20261117000194`) | PostgreSQL via Supabase |
| Tests (DB) | wumi-health | `supabase/tests/` (94 pgTAP files, counted 2026-11-19) | `npx supabase test db` |
| Tests (web) | wumi-platform | `apps/hospital-web/tests/` (Playwright + unit) | 55 Playwright / 20 axe routes — baseline from `SESSION_STATE.md`, not re-run in this discovery |
| Tests (mobile) | wumi-health | `test/` (Dart) | 1,013 tests — baseline from `SESSION_STATE.md`, not re-run in this discovery |

### 2.2 Data stores

- **PostgreSQL (Supabase):** single database, multi-tenant via RLS. Tables: identity, organization, patient, clinical, operations, financial, commercial, governance, outbox. Migrations 000001–000194.
- **Local SQLite (Drift):** mobile offline cache + outbox queue (encrypted envelope).
- **Object storage:** Supabase Storage for attachments (not yet exercised in production).

### 2.3 Auth and tenant boundaries

- **Auth:** Supabase Auth (`auth.users`, `auth.sessions`). Step-up gate for sensitive actions (`lib/core/auth/step_up_gate.dart`).
- **Tenant isolation:** RLS on all tables; `authz.is_active()` + `authz.has_permission()` RPCs. Facility-scoped memberships (`facility_memberships` table).
- **CNIC-anchored records:** Patient identity uses Wumi-generated ID; CNIC/passport are validated attributes, never PK (`PLATFORM_MAP.md` non-negotiables).
- **Consent governance:** `api_grant_consent` / `api_revoke_consent` (migration 20260618000026); consent-gated reads on clinical data.
- **Labs/pharmacy rails:** `rails_entries` accrues; dispense gated by safety findings (`dispense_test.sql` assertion 15 hard-stops contraindicated).

### 2.4 Offline-sync paths

- **Outbox:** Drift-backed queue, 4 safe ops (identity, consent grant/revoke, medical info). Payload encrypted at enqueue with keystore-held AES-GCM (ADR-P05-01; G-26 partial). Replay via `api_replay_outbox_write`. Version-token conflict detection (`patients.updated_at` microsecond) — G-27 **[UNPROVEN]**: server token movement landed (migration 187) but device-side capture is contested (security REJECT) and blocker B (cold-start token persistence) is open.
- **Clinical notes:** append-only versions; amendments create new versions. No offline clinical writes (OFF-01/OFF-02 prohibit clinical writes from outbox).

### 2.5 Cross-repo interfaces

- **API contracts:** OpenAPI spec in wumi-platform (`docs/interop/`). Mobile calls Supabase RPCs directly.
- **FHIR R4:** export endpoint `api_export_fhir_bundle` (migration `20261117000169_fhir_export.sql`). Structural validation only, not external conformance.
- **Web workstation → Supabase:** Next.js uses `@supabase/ssr` with the **anon key and the user's JWT in httpOnly cookies** (`src/lib/supabase/server.ts`, `client.ts`); RLS is enforced per request. There is no service-role client in this app.

**Separate milestone (not a gap row):** ADR-0016 Phase 2 unified dashboard shell — 17 protected pages under an `(shell)` route group, facility-switch context clearing added. ACCEPTED 2026-11-18 (directive 004): QA and security both APPROVED after two QA REJECT cycles; lint/build and 55 Playwright / 20 axe routes green; both repos pushed clean. Evidence: `SESSION_STATE.md` directive 004 entry. Tracked outside this gap register.

---

## 3. AI capabilities actually implemented

**None.** No AI/LLM capability is implemented in code across any repo.

| Claimed capability | Status | Evidence |
|---|---|---|
| AI Scribe | **Planned only** | `wumi-platform/docs/ai/AI-SCRIBE-READINESS.md` (G-69..G-74) — five missing contracts (provider terms, dataset, reviewer, prompt registry, draft-UI). No provider, no code, no PHI exposure. |
| AI gateway | **Planned** | Gap G-13: absent. Constitution design only. |
| AI routing/provenance | **Planned** | Platform map lists AI domain but no implementation. |

**Conclusion:** Zero AI capabilities in code. All AI work is design/readiness documents only.

---

## 4. GAP REGISTER

Ranked by priority: patient safety → data integrity → security → cross-tenant exposure → broken workflow → missing capability → performance → maintainability.

| ID | Domain | Gap | Evidence | Severity | Owner | Acceptance criteria | Status |
|---|---|---|---|---|---|---|---|
| G-82 | Patient safety | Contraindication policy: DB hard-stops contraindicated dispenses but `errors.ts`/`API-STANDARDS.md` promise an override path the RPC refuses | `docs/clinical/CONTRAINDICATION-POLICY.md`; `dispense_test.sql` assertion 15; 07-clinical DASHBOARD-WORKFLOWS.md | S1 | 07-clinical (needs named safety officer) | Named safety officer signs one of two options; severity-specific refusal enforced | Blocked on human sign-off |
| G-27 | Data integrity | No offline conflict detection end-to-end: replay is last-write-wins; two devices editing one fact silently overwrite | `docs/REMAINING.md` P-05; security REJECT in unintegrated review artifact `wumi-hive/workspaces/08-security/wumi-platform/docs/security/OUTBOX-REPLAY-SECURITY.md`; `OUTBOX-DB-CONCURRENCY.md` §5 R1/R2; blocker A closed (migration `20261117000187`), blocker B (cold-start token) open. Named tests: `supabase/tests/outbox_version_bump_test.sql` (11 assertions), `test/core/outbox_base_version_test.dart`, `test/core/two_device_conflict_test.dart` | S1 | 03-backend + 04-database | An agent claim of "30 passing tests" is NOT accepted evidence and is not attributed to a named test. `two_device_conflict_test.dart` exercises only Drift outbox status primitives with a test-local replay callback — it is NOT two-device or Supabase E2E and must not be cited as G-27 proof. Conflict detection stays **[UNPROVEN]** until the security REJECT is cleared in a merged artifact, blocker B closes (token persisted at read time), and a joined Supabase + two-Dart-device run passes with real RPC conflict responses. | In progress — security REJECT open, blocker B open |
| G-41 | Security | Super-admin reach not narrowed: a global membership reaches 30 RPCs and holds 7 of 18 permissions everywhere; three narrowing proposals unimplemented | `docs/security/SUPER-ADMIN-REACH.md` (measured 30 RPCs, 7/18 permissions) | S1 | 08-security | One of three proposals implemented and verified | Open |
| G-07 | Broken workflow | NADRA verification: adapter ships `disabled`, registration does not depend on it | `07-INTEGRATIONS/NADRA-PROPOSAL-ASSESSMENT.md` §3; `identity_verifications` table + 3 RPCs | S2 | 07-clinical + founder | Licence + sandbox + N-3 sub-tenancy answer | Blocked on external (NADRA) |
| G-11 | Missing capability | No rails payout/settlement; `rails_entries` accrues only | `docs/REMAINING.md` | S2 | 03-backend | Payout periods `invoiced`/`settled` + reconciliation report | Open |
| G-13 | Missing capability | No AI gateway; AI Constitution is design only | Gap register G-13 | S2 | 06-ai | Gateway skeleton + one non-clinical task | Open (no PHI provider) |
| G-14 | Missing capability | No FHIR export | Gap register G-14 | S2 | 07-clinical | Map Patient/Encounter/Observation, validate in CI | Partial (export endpoint exists, structural validation only) |
| G-15 | Missing capability | No WhatsApp integration | Gap register G-15 | S2 | 03-backend | After Meta verification (WA-01..WA-08) | Blocked on external (Meta) |
| G-16 | Missing capability | No claims/insurance | Gap register G-16 | S2 | 03-backend | ADR, then schema | Open |
| G-17 | Missing capability | No procurement/inventory | Gap register G-17 | S2 | 03-backend | ADR, then schema | Open |
| G-18 | Security | Rate limiting: writes covered (63 tables), reads unlimited (50 reading `api_*` unwired) | `authz.rate_limit_unwired()` measured 2026-11-15 | S2 | 03-backend | Wire `authz.rate_limit` into reading RPCs, highest-cost first | Partial |
| G-20 | Performance | Performance budgets are intentions; no `Server-Timing`, no p95 measurement | `docs/REMAINING.md` | S3 | 10-infra | Instrument one RPC, set numbers | Open |
| G-22 | Maintainability | Deck numbers stale vs code (billing/rails listed as future; both ship) | `docs/REMAINING.md` | S3 | founder | Regenerate two slides | Open |
| G-23 | Maintainability | Two UI stacks, one design language, no shared token artifact | `docs/REMAINING.md` | S3 | 05-frontend | Generate CSS vars from Dart token file | Open |
| G-24 | Maintainability | Urdu/RTL not exercised on workstation | `docs/REMAINING.md` | S3 | 05-frontend | Market decision, then implement | Open (market decision) |
| G-26 | Security | Queued offline payloads encrypted at rest on device — AES-GCM primitive exists (`ColumnCipher`), but **column wiring to actual PHI columns is Phase 2 and not done** (`column_cipher.dart:11-13`); hardware keystore backing unproven | `docs/architecture/OFFLINE-CONFLICTS.md` ADR-P05-01 lines 10-48; `lib/core/crypto/column_cipher.dart:11-13`; `pubspec.lock` (`flutter_secure_storage 10.3.1`, `cryptography 2.9.0`) | S2 | 03-backend | Wire the cipher into the PHI payload columns, then prove keystore backing on a real handset. No SQLCipher needed — ADR rejected it. | Open — primitive present, wiring absent, device backing `[UNPROVEN]` |
| G-31 | Security | CI PHI gate fails closed; needs `WUMI_SCHEMA_REPO_TOKEN` secret | `docs/REMAINING.md` | S2 | 10-infra + founder | Create secret in Vercel; CI lint scans SQL | Blocked on founder (secret creation) |
| G-42/G-44/G-47/G-50/G-66 | Data integrity | Retention family: retention, deletion/anonymisation, de-identification, legal hold, numeric observations in plaintext | `docs/decisions/` (one-page notes) | S2 | founder + 04-database | Legal/product rulings, then code | Blocked on legal |
| G-63 | Broken workflow | No named terminology reviewer granted `terminology.review` | `docs/REMAINING.md` | S2 | founder | Grant permission to named clinician | Blocked on human |
| G-68 | Broken workflow | No named clinical safety officer | `docs/REMAINING.md` | S1 | founder | Name safety officer for G-82 | Blocked on human |
| G-69..G-74 | Missing capability | AI Scribe: no provider, dataset, reviewer, prompt registry, draft-UI | `docs/ai/AI-SCRIBE-READINESS.md` | S2 | 06-ai + founder | Named reviewer + PHI-permitted provider first | Blocked on human/provider |
| G-76 | Broken workflow | e2e required check needs `WUMI_SCHEMA_TOKEN` + `WUMI_SCHEMA_REPO` | `docs/REMAINING.md` | S2 | 10-infra + founder | Create secrets; re-run CI | Blocked on founder |
| G-85 | Security | Who may DENY a permission: global admin can lock facility admin out | `docs/decisions/G-85-deny-override.md` | S1 | 08-security + founder | Sign one of four options; implement | Blocked on decision |
| G-06 (tail) | Data integrity | Family-level consent resolver deliberately absent | `docs/REMAINING.md` | S2 | 07-clinical + founder | Consent decision on family-wide summary | Blocked on decision |
| G-05 | Data integrity | Hosted PITR unmeasured | `docs/REMAINING.md` | S2 | 10-infra | Hosted PITR drill | Open |
| G-83 | Cross-tenant exposure | Reception lookup is clinician-only; `identity.lookup` + `api_lookup_patient_demographics` | Gap register (closed for clinical; reception desk uses separate RPC) | S3 | 03-backend | Nothing — shipped | Closed |
| G-12 | Broken workflow | No staff-facing queue/outbox surface | `docs/REMAINING.md`; 05-frontend `/outbox` prototype | S3 | 05-frontend | Merge `/outbox` prototype | In progress (uncommitted) |
| G-04 | Patient safety | Receipt print not verified on paper/PDF | Gap register G-04 | S3 | 05-frontend | Check one printed page | Open |
| G-28 | Broken workflow | Reception lookup clinician-only — CLOSED | Gap register | S3 | — | — | Closed |

---

## 5. Evidence summary

- **Commit hashes at discovery:** wumi-health `1bd787240b4a5f24825bb1f41ea0c79ac70b40f4`; wumi-platform `5b3a40df06d5f23e74c005344037dbf9f647a0b3`; launchpad `6ba69827ed8a09ce7eef5f1a126807e67d2540d9`.
- **Measured 2026-11-19 against the repo:** 192 migrations (head `20261117000194`), 94 pgTAP files (`find supabase/tests -name '*.sql'`), FHIR RPC in `20261117000169_fhir_export.sql`, no service-role client in `apps/hospital-web/src/lib/supabase/`.
- **Measured 2026-11-19 on a clean reset (`npx supabase db reset` → `npx supabase test db` → `flutter test` → `npx playwright test`):** 94 pgTAP files / **1,635 assertions PASS**; Flutter **1,017 PASS, 1 skipped**; Playwright **58 PASS** (20 axe routes). No production data, no deploy, website untouched. Earlier 55 Playwright / 1,013 Dart figures were baselines, now superseded.
- **Named tests cited in this document:** `dispense_test.sql` (assertion 15), `outbox_version_bump_test.sql` (11 assertions), `test/core/outbox_base_version_test.dart`, `test/core/two_device_conflict_test.dart` (status primitives only — not G-27 E2E). The prior unattributed "30 passing tests" claim is withdrawn.
- **AI:** zero implemented. All AI work is design/readiness documents.

---

## 6. Open decisions required from founder

1. WUMI_SCHEMA_REPO_TOKEN creation (Vercel) — unblocks CI lint.
2. Named clinical safety officer (G-68) — unblocks G-82.
3. Named terminology reviewer (G-63).
4. G-85 deny-override policy sign-off.
5. G-06 family-level consent decision.
6. AI Scribe: named reviewer + PHI-permitted provider (G-69..G-74).
7. Branch protection (repo admin).
8. Urdu/RTL scope decision (G-24).

---

## 7. Independent review record (QA + security)

Both independent reviewers returned **REJECT FOR INTEGRATION** on the first draft. Findings and remediation:

| Ref | Reviewer | Finding | Remediation |
|---|---|---|---|
| F1 | Security (MEDIUM) | "service role; RLS enforced" was false and self-contradictory; app uses anon key + user JWT via `@supabase/ssr` | §2.5 rewritten with `server.ts`/`client.ts` evidence |
| F2 | Security (MEDIUM) | Two-device test named/cited as G-27 proof; verdict lived in a test-local closure | Test renamed to outbox status primitives; scope comment added; G-27 row explicitly forbids citing it as E2E; self-referential token assertions removed |
| F3 | Security (LOW) | Stale readiness figures / ADR-0016 status | §2.1 and §5 dated and corrected; ADR-0016 marked accepted with directive 004 evidence |
| Q1 | QA | No tracked tasks created; no `hive_chief_report` filed | Three tasks created: `5b0b7d57-f6bf-4134-9445-23e599e91009` (G-27), `d7096f7d-bc1f-45ce-8426-4415e6da24d9` (G-41), `c675e8b4-b032-4b7f-97af-29111bc26eca` (G-26). Chief report filed against instruction `1208ff0a-447d-412f-9b25-5f586d5b00ca` |
| Q2 | QA | pgTAP 95 → actual 94; 14 broken `docs/operations/REMAINING.md` paths; wrong FHIR migration; security-review artifact path | All corrected; unintegrated security REJECT labelled as such |
| Q3 | QA | G-26 "encryption implemented" overstated — column wiring is Phase 2 and absent | G-26 reopened as Open with `column_cipher.dart:11-13` evidence |
| Q4 | QA | Two-device test degraded from two DBs + disclaimer to one DB with no disclaimer | Scope comment restored; honest naming; real joined E2E remains a tracked task |

**Closed after remediation (2026-11-19):** clean-reset full gate above passed; Founder accepted the Chief report on instruction `1208ff0a...`, recorded decision `40a3d74b-adfe-4fd3-b901-5c4814695972` and issued follow-up instruction `f1b31fe8-bf81-4552-9b8c-c3725217ca09` (G-27 joined E2E). A structured founder escalation for G-82/G-68 is PENDING with a recommendation to freeze override capability pending a named safety officer; no restricted action was performed. Security verdict attachments are review records, not merged repo artifacts; the G-27 security REJECT remains open. Final independent re-review of the remediated diff is still outstanding.
