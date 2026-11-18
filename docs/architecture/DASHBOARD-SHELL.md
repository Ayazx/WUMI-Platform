# ADR-0016 (proposed) — One multi-tenant shell for six dashboard archetypes

**Status:** proposed · 2026-11-17 · author `02-architecture` · sign-off `01-chief` (changes current nav behaviour)
**Scope:** contract only. No source, schema, token, or public-site change is made by this ADR.
**Authority:** `docs/constitution/` is in force. Where this doc and the constitution disagree, the constitution wins and this doc is corrected (DESIGN-CONSTITUTION D-00 logic).

## 1. Context — what is measured today

| Fact | Evidence |
|---|---|
| Six dashboard archetypes are in scope: patient, doctor, clinic, hospital, pharmacy, admin | chief task `534cb09f` |
| One workstation exists: Next.js `apps/hospital-web`, 20 `page.tsx` routes | `apps/hospital-web/src/app/` |
| There is no shell. `<Nav />` is imported and rendered by 16 pages inside `<main>`; root layout renders only `<html>/<body>` | `src/app/layout.tsx:20-28`, `src/components/nav.tsx` |
| Nav is one static 11-link array shown to every authenticated role. There is no role→link map | `src/components/nav.tsx:3-15` |
| No route-level role gate. Middleware gates auth, AAL2 and outage only | `src/middleware.ts:30-74` |
| Authority is resolved in PostgreSQL at call time: `authz.has_permission` uses membership + role defaults + per-user grant/deny (deny wins) | `constitution/08-SECURITY-AND-PRIVACY/ACCESS-CONTROL.md` §3-4 |
| 9 DB roles, 13-15 named permissions; admin email local-parts are **not** role values | `ACCESS-CONTROL.md` §2, `docs/DEMO.md:32-40` |
| The record is patient-scoped; access is facility-scoped. `NULL` org is `invalid_argument`, never "all facilities" | `TENANT-ISOLATION.md` §1, §3 TI-01 |
| Every page silently picks the first facility with `.from("facilities").select(...).limit(1)`; no org switcher, no org context | e.g. `src/app/page.tsx:24-27`, `queue/page.tsx:37-40`, `billing/page.tsx:39-40` |
| One token layer already exists (dark desk theme, CSS custom properties + `@theme inline`); four UI primitives exist | `src/app/globals.css:10-71`; `src/components/ui/{button,banner,status-badge,submit-button}.tsx` |
| Patient portal and public site are **separate surfaces** by ADR-0001; public website is frozen | `docs/decisions/ADR-0001-application-surfaces.md`, workspace charter |
| One known violation: `/worklist` passes `p_organization_id: null` | `src/app/worklist/page.tsx:10-11` vs TI-01 |

## 2. Decision

**One shell component, one nav registry, one active facility** serve all six archetypes. The shell is a layout for authenticated surfaces inside `apps/hospital-web`; it owns chrome (brand, tenant context, nav, sign-out), never data. Six archetypes are six *configurations of that shell*, not six apps and not six JWT roles. All clinical and financial authority stays in PostgreSQL; nav visibility is a courtesy derived from a **database-provided capability set**, never from `app_metadata.role`.

Shell principles:

- **S-1** Mount the shell once in a protected route-group layout. Pages stop mounting their own `<Nav/>`; no page keeps a local `Shell()` helper.
- **S-2** One nav registry declares each link's route, label, required permission, and owning archetype(s). Nothing else may add a link.
- **S-3** No new colour, type, radius, or token. The shell consumes the existing `globals.css` variables and existing UI primitives only.
- **S-4** Every server-side read in a shell-owned route receives a concrete active facility id. `NULL` is never a facility.
- **S-5** Facility switch invalidates patient-scoped context and re-computes nav. A patient id from facility A must not survive into facility B.
- **S-6** Hidden link ≠ denied access. The RPC remains the only gate; deep links stay legal and stay refused by the database.

## 3. User types

Six archetypes are **surfaces**, not a sixth role model. The DB role model (9 roles) is unchanged.

| Archetype | Surface | DB roles that can reach it | Typical seeded account | What it is for |
|---|---|---|---|---|
| patient | Separate patient portal (ADR-0001), **not** the workstation | `patient` | `patient@` (no TOTP in seed — not a demo account) | Own record, own consents, own vault; no org scope (AC-09) |
| doctor | Clinician desk | `doctor`, plus `nurse` for clinical read/write per policy | `doctor@` | Chart, orders, Rx, result review, sign/close |
| clinic | Clinic front desk and clinic operations | `nurse`, `clinic_admin` | `nurse@`, `clinic.admin@` | Reception lookup, schedule, queue, clinic billing |
| hospital | Hospital operations at org scope | `hospital_admin` | `hospital.admin@` | Org ledger, staff, incident/freeze, cross-desk oversight |
| pharmacy | Dispensing and medical-rail desks | `pharmacist`, `lab_technician`, `lab_admin` | `pharmacist@`, `lab.tech@` | Inbox claim, safety check + dispense; lab result entry and release |
| admin | Global administration | `super_admin` (`facility_memberships.facility_id IS NULL`) | none in demo | Cross-facility administration; bounded today only by G-41 |

Reception is a *desk*, not an archetype: it belongs to `clinic`, and today its lookup RPC is clinician-gated (`encounter.write`), so `clinic.admin@` is refused (G-83, `DEMO.md:38-40`). Lab is a desk under `pharmacy` for shell purposes; no new archetype is created for it. The five-role set used by `07-clinical` (`clinic_admin`, `nurse`, `doctor`, `lab_technician`, `pharmacist`) is the demo-persona subset of this table.

## 4. Tenant relationships

1. **Tenant unit = organization/facility.** Membership is `(user, role, facility_id)`; `facility_id IS NULL` is reserved for `super_admin` (TI-04).
2. **Active facility** is resolved from membership rows, not from `facilities.limit(1)`. If the user has one membership, it is selected. If more than one, the shell requires an explicit choice persisted in the session; if none, no dashboard renders.
3. **Every cross-facility RPC gets a concrete `p_organization_id`.** Global admins still pick one facility per view: "all facilities" is not a valid RPC argument (TI-01, R-04). The existing `worklist:null` call is a defect to fix when the shell lands, not an exception to grant.
4. **Patient record is not partitioned by tenant.** A patient seen at two facilities has one record. Facility A's note is hidden from facility B by consent + membership resolved at read time, not by row ownership (TENANT-ISOLATION §1, TI-03).
5. **Facility switch is a context boundary.** Clear patient id, encounter id, invoice id, and inbox selection; recompute nav; do not reuse a cached RPC result across facilities.
6. **Deny overrides are tenant-aware.** A per-user deny at the active facility removes the nav link at that facility and must still be enforced by `authz.has_permission` on every RPC (AC-04).
7. **Patient archetype never holds a facility membership.** No patient/staff hybrid (AC-09).

## 5. Nav boundaries

- Nav is computed server-side from the active facility plus a DB capability set. **C-6 resolved 2026-11-17 by `03-backend`: the existing `api_get_user_permissions(p_user_id, p_facility_id)` is insufficient** — wrong argument (facility, not `p_organization_id`), gated on `staff.view` which lab/pharmacy roles do not hold, and it enumerates catalog permissions only (no desk-role checks). Prerequisite before any nav wiring: a read-only `public.api_get_my_dashboard_capabilities(p_organization_id uuid) returns jsonb`, caller from `auth.uid()` (AC-02), fixed boolean keys derived at that org, **one per nav route** (agreed with `03-backend` 2026-11-17): `overview`, `reception`, `queue`, `schedule`, `worklist`, `patients`, `visits`, `billing`, `rails`, `lab`, `pharmacy`, `merge`, `operations`, `sessions`, `outbox`. Fail-closed on unknown key, `not_authorized` on no active membership or no concrete org, no implicit all-facilities widening, step-up stays action-time. `billing` also covers `/billing/[id]` and the nav-free printable receipt; `lab` covers `/lab/[orderId]`; `visits` covers `/visits/[id]`. A boolean is **not** a per-patient decision: `patients`/`visits` mean "this desk is available at this org"; consent and authorship stay in the RPC (S-6). **Landed 2026-11-17 as migration …0186** (`api_get_my_dashboard_capabilities`, 16 pgTAP assertions); see C-6.
- A link appears only when its required permission is granted at the active facility. Unknown capabilities fail closed: hide the link.
- The shell never reads a role from a JWT claim. `serverClaims()` in `src/lib/auth/claims.ts` is display-only and must not grow nav logic (AC-02).
- Auth routes (`/login`, `/login/mfa`, `/unavailable`, `/auth/signout`) are outside the shell. The printable receipt is outside the nav by design — its print CSS already hides `nav` (`globals.css:98-102`).
- One nav registry; no page-local nav, no second `<nav aria-label="Main">`, no link added from a page.
- A hidden link never narrows the API: typed URLs, bookmarks, and old tabs still reach the RPC and are refused there (AC-01, S-01). refusal copy stays persistent banner text (WF-09).
- Break-glass and step-up actions remain explicitly re-authenticated; the shell does not cache an AAL2 decision across a facility switch (AC-07, AC-08).

## 6. Route ownership

"Owner" = the archetype whose nav registers the route. Secondary archetypes may deep-link to it if the RPC grants permission; ownership does not grant access. Every route keeps its server-side read and three states (loading, empty, error) per WEB-FRONTEND-STANDARDS §3.

| Route | Owner | Secondary | Gate (declared in nav registry) | RPC read | Current state |
|---|---|---|---|---|---|
| `/` overview | clinic, hospital, doctor, pharmacy, admin | — | any authenticated dashboard | `api_get_provider_schedule`, `api_get_lab_inbox`, `api_get_pharmacy_inbox`, `api_list_invoices` | tiles already show "—" when unreadable |
| `/reception` | clinic (desk) | doctor | `encounter.write` (current RPC gate) | `api_lookup_patient_demographics` → `api_lookup_patient` | admins refused — G-83 |
| `/queue` | clinic | doctor | `appointment.write` | `api_get_provider_schedule` | — |
| `/schedule` | clinic | doctor | `availability.write` / `appointment.write` | `api_get_available_slots` | — |
| `/worklist` | doctor | nurse, clinic | `encounter.write` | `api_get_clinician_worklist` | **fixed in MASTER-007: explicit facility only; NULL fails closed** |
| `/patients/[id]` | doctor | nurse | `authz.has_patient_access` (consent at call time) | `api_get_patient_record`, `api_get_clinician_summary` | refusal branch already honest |
| `/visits/[id]` | doctor | nurse | authored visit | `api_get_encounter_visit` | addendum author-only |
| `/merge` | admin, clinic, hospital | — | `patient.merge` (ADR-0012; not listed in ACCESS-CONTROL §2 — resolve) | `api_has_permission` | existing UI gate |
| `/billing`, `/billing/[id]` | clinic, hospital | admin | `billing.manage` | `api_list_invoices`, `api_get_invoice` | — |
| `/billing/[id]/receipt` | no nav owner | clinic, hospital | same invoice read | `api_get_invoice`, `api_get_patient_record` | intentional print view, no nav |
| `/rails` | hospital, admin | clinic | `billing.manage` (ledger) | `api_get_rails_ledger` | — |
| `/lab` | pharmacy (lab desk) | hospital | lab facility membership | `api_get_lab_inbox` | refusal `not_a_lab_member` |
| `/lab/[orderId]` | pharmacy (lab desk) | — | lab facility membership | `api_get_lab_order_detail` | **local `Shell()` at :256-264 — remove** |
| `/pharmacy` | pharmacy | — | pharmacy facility membership + step-up | `api_get_pharmacy_inbox` | refusal `not_a_pharmacy_member` |
| `/operations` | hospital, admin | — | `staff.manage` | `api_get_facility_state`, `api_list_incidents` | existing UI gate |
| `/sessions` | all staff archetypes | — | own account only | `api_list_my_sessions` | account route, not tenant-scoped |
| `/outbox` | all staff archetypes | — | active membership at the org; rows are caller-scoped (G-12) | `api_get_outbox_status` | Stage 8 staff desk, reported by `05-frontend` 2026-11-17; not present in this worktree, so unread. Ships with per-page `<Nav/>` by C-6 hold — one more page for the shell migration |
| `/login`, `/login/mfa`, `/unavailable`, `/auth/signout` | none | — | middleware only | — | outside shell |
| Patient portal routes | patient | — | own record only | `api_get_my_*` RPCs | separate surface; not owned here |

Disposition: move `<Nav/>` out of 16 pages into the protected layout; delete the local `Shell()` in `/lab/[orderId]`; keep `/billing/[id]/receipt` nav-free; leave middleware untouched.

## 7. Reuse contract

- Tokens: read from `apps/hospital-web/src/app/globals.css` (`--surface-*`, `--text-*`, `--accent*`, `--success/warn/danger*`, `--radius-token-*`, `--ring`, `@theme inline` utilities). The shell defines **zero** new custom properties and **zero** hex literals.
- Primitives: reuse `Button`, `Banner`, `StatusBadge`, `SubmitButton` from `src/components/ui/`. No second button, table, badge, or nav.
- Type and motion: Geist via existing `next/font`; no new font; `prefers-reduced-motion` and `:focus-visible` already global. No animated clinical value (D-12).
- Theme: the workstation is the **dark desk theme** as coded (`globals.css:3-9,73-74`). DESIGN-CONSTITUTION D-04 says "Sky Clinical light"; that line is stale for this surface and is recorded in §9 rather than silently followed.
- No new dependency (R-11). No new API version. No schema migration belongs to this ADR.

## 8. Must not disturb

1. **`wumi-health-launchpad` public website** — every file, page, navigation item, design token, and visual identity. Frozen. This ADR changes no file there.
2. **`/Users/mac/Founder-OS/WUMI/vault/`** — investor materials, decks, verified facts.
3. **`apps/hospital-web/src/app/globals.css` token values and names** — shell consumes them; no restyle, no light-mode flip, no palette literal.
4. **Shared primitives** under `src/components/ui/` — reuse, do not fork or edit for shell-only needs.
5. **Mobile repo `Ayazx/WUMI-V1.01`** and its token authority `lib/core/theme/app_color_tokens.dart`, `wumi-health/docs/DESIGN-SYSTEM.md`, `UX-PATTERNS.md`.
6. **PostgreSQL rules**: RLS policies, `authz.has_permission`, RPC signatures, 186 migrations, audit trigger, rate-limit triggers, ADR-0002/0008/0012/0013/0014/0015. Shell is presentation only.
7. **Auth middleware** — AAL2 challenge, outage → `/unavailable`, sign-in redirect, sign-out POST.
8. **RPC-side authorization and audit** — a nav change must never be used as a control; every refusal stays in the database.
9. **Print view** `/billing/[id]/receipt` — no nav, `@media print` behaviour preserved.
10. **Seed/demo accounts and `docs/DEMO.md` walkthrough** — this ADR changes no account or role.
11. **Repo boundaries** — commit on `hive/02-architecture` only; no push, no branch deletion, no schema repo write, no production deploy.

## 9. Contradictions to resolve before implementation

| # | Conflict | Position taken here |
|---|---|---|
| C-1 | D-04 "Sky Clinical light" vs coded dark desk theme | Code wins for the workstation; correct D-04 in a separate docs PR |
| C-2 | Nav shows 11 links to all roles vs AC-01 "UI gate is a courtesy" | S-2/S-5 introduce the first role-aware nav; courtesy only, never a control |
| C-3 | `/worklist` passes `p_organization_id: null` vs TI-01 | Defect; shell must pass a concrete facility. Tracked, not grandfathered |
| C-4 | `claims.ts` reads `app_metadata.role` vs AC-02 "never read a role from JWT" | Display-only today; shell must not consume it for nav |
| C-5 | `patient.merge` used in code/ADR-0012 but absent from ACCESS-CONTROL §2 list | **Answer from `08-security` 2026-11-17, not yet applied:** add `patient.merge` after `provenance.write`, before `break_glass.access`; list then has 16 entries (stale count says 13). Full DB reconciliation needs `identity.lookup`, `identity.verify`, `terminology.review` too (19 in `authz.permissions`) with count 19. Constitution is authoritative and unchanged — `08-security` owns the edit; `/merge` nav does not depend on it because ADR-0012 defines the permission and migration …0146 grants it |
| C-6 | **RESOLVED 2026-11-17 (`03-backend`)** — `api_get_user_permissions` cannot drive nav | Three reasons: takes `p_facility_id` not `p_organization_id`; requires `staff.view` which `lab_technician`/`lab_admin`/`pharmacist` lack (migration …0029); cannot express desk-role checks used by `api_get_lab_inbox`/`api_get_pharmacy_inbox` (…0079/…0088/…0102/…0106). `patient.merge` is a real catalog permission (…0146) but unreachable through this RPC for those roles. Fix = new read-only capability RPC in §5; landed by `03-backend` 2026-11-17 as migration …0186 (16/16 pgTAP), uncommitted in its worktree |
| C-7 *(new)* | No RPC lists the caller's facility memberships — confirmed by `03-backend` 2026-11-17 | Resolved by backend lane: `public.api_get_my_facilities() returns table(organization_id uuid, name text, role text)` (migration …0188 + `my_facilities_test.sql`, landed 2026-11-17 in `03-backend` worktree, uncommitted; 9/9 new pgTAP + 16/16 capability + 17/17 read-limits, delta-only proof inside one rolled-back transaction, **not** the full DB-20 gate). Caller from `auth.uid()`, active membership window, inactive account returns no rows, no identity → `not_authenticated`, no JWT role, **no NULL organization row**. A global `super_admin` membership is expanded into concrete facility rows with `role='super_admin'` — not a widening (global already resolves at every facility, TI-04), and it keeps `p_organization_id` concrete (TI-01). This RPC is the single source for the shell's active org; **do not keep a parallel direct `facility_memberships` read** (second source of truth). **Do not substitute `facilities.limit(1)`** |
| C-8 *(new)* | Multi-facility and global-only users in Phase 1 | `api_get_my_facilities()` may return several concrete facilities. Phase 1 requires exactly one; more than one, none, or capability RPC failure → fail closed with an honest "no facility selected" state, never a blank nav that looks like no permissions and never a silent first pick. Explicit facility selector is Phase 2 |

## 10. Rejected alternatives

- **Six separate dashboard apps** — duplicates tokens, nav, and auth; violates D-07/WF-01 and gives six places to drift.
- **Nav driven by JWT role claim** — AC-02; client-writable metadata, stale after a permission change.
- **Tenant partitioning of patient rows** — wrong model (TENANT-ISOLATION §1); would break the longitudinal record.
- **Implicit "all facilities" for global admins** — TI-01; every RPC needs a concrete org, and a silent widen is the known defect class.
- **Porting public-site tokens/visual identity into the shell** — public site is frozen and its tokens are a different design language.
- **Per-page `Shell()` wrappers** — the current defect; one layout replaces them.

## 11. Consequences and acceptance

**Consequences.** One shared layout and one nav registry become a single point of change — good for consistency, and a nav-registry bug hides a desk for everyone. Facility switching becomes a real user action that must be trained and tested. Global admins lose the fiction of an unscoped view and must select a facility.

**Implementation sequencing (agreed with `05-frontend` 2026-11-17).** Two PRs, not one. Phase 1: capability read helper + one 15-key nav registry + capability-aware `<Nav/>`; pages keep mounting `<Nav/>` as today, which is a safe transitional state because the nav reads its own capability data. Phase 2 (mechanical, behaviour-preserving): mount the shell once in the protected route-group layout, remove per-page `<Nav/>` from the 16 pages and the local `Shell()` in `/lab/[orderId]`, keep the receipt nav-free. Phase 1 MUST NOT ship with `facilities.limit(1)` as the active org — S-4/TI-01 require a membership-resolved concrete facility. The active org comes from `api_get_my_facilities()` (C-7), not from `facilities.limit(1)` and not from a page-local `facility_memberships` SELECT — one source, fail closed when zero or several facilities resolve (C-8).

**Acceptance (for the future implementation PR, not claimed here).** `npm run lint` (token + PHI gates self-test), `npm run build`, Playwright route/role tests asserting (a) each archetype sees only its registered links, (b) a typed URL to a hidden route is refused by the RPC with the existing refusal copy, (c) switching facility clears patient context and recomputes nav, (d) receipt still renders with no nav, (e) no hex literal outside `globals.css`. No test has been run for this ADR — it changes no code.

**Phase 1 verification, reported by `05-frontend` 2026-11-17 (not independently re-run by architecture):** rendered nav shows only registered links for clinic and pharmacy capability sets; a typed `/lab` under pharmacy caps is refused by the RPC with the existing `not_a_lab_member` copy; zero, two, or null capabilities render a persistent "No facility selected" state with zero links; receipt has zero Nav imports; token gate, 9 unit tests, lint and `next build` green. Facility-switch context clearing (acceptance c) is a Phase 2 item and remains unverified.

**Reverse if:** a genuine need appears for two different chrome systems (e.g. kiosk vs desk), or a regulator requires the archetypes to be separately deployed. Even then, one nav registry and one capability source remain.
