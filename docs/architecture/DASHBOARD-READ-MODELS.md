# Dashboard read models — inventory (read-only, 2026-11-17)

Scope: **inventory only**. This document adds no SQL, no RPC and no UI code. Every row names a
test file that exists in `wumi-health/supabase/tests/`; where no named test exists, the claim is
marked UNPROVEN instead of being asserted.

Authority: `docs/constitution/13-ROADMAP/ARCHITECTURAL-GAPS.md` §14, `docs/REMAINING.md`,
`docs/operations/HOW-TO-SEE.md`, and `docs/architecture/DASHBOARD-SHELL.md` (ADR-0016, §5–6).

Proof standard: the named tests below are prior, file-level evidence. This inventory does **not**
claim the DB-20 clean-reset gate (`db reset` → `test db`); team 04 owns that gate and reports it
separately. A new migration verified inside one rolled-back transaction proves the delta only.

## 1. Contract

- Nav visibility is a courtesy (AC-01/S-6). The RPC remains the authority; a hidden link never
  narrows the API and a typed URL is still refused by the database.
- The shell must not read a role from a JWT (AC-02). Capability comes from the database.
- Every tenant-scoped read takes a **concrete** `p_organization_id`; `NULL` is a defect, not an
  "all facilities" view (TI-01 / ADR C-3).
- "Desk available at this org" is not "access to any patient". Consent, authorship and facility
  membership are re-evaluated inside each read RPC.

## 2. Existing RPCs that can back dashboard tiles

| Dashboard tile / route | RPC (named parameters where material) | Permission / authority at read time | Exact refusal codes | Named test |
|---|---|---|---|---|
| Overview · "In the waiting room" → `/queue` | `api_get_provider_schedule(p_practitioner_id, p_organization_id)` | authenticated caller + org scope; per-practitioner schedule | `not_authenticated`, `not_authorized`, `invalid_argument`, `invalid_range`, `range_too_large` | `appointment_booking_test.sql` |
| Overview · "Results to release" → `/lab` | `api_get_lab_inbox()` | lab membership at the caller's facility; no `staff.view` needed | `not_authenticated`, `not_authorized` (lab-scoped helper boundary) | `lab_inbox_rls_test.sql`; lab-role refusal `not_a_lab_member` in `lab_results_read_test.sql` |
| Overview · "Scripts to dispense" → `/pharmacy` | `api_get_pharmacy_inbox()` | `pharmacist` membership at the caller's facility | `not_authenticated`, `not_authorized` (feed boundary); `not_a_pharmacy_member` on the lifecycle reads | `pharmacy_inbox_rls_test.sql` |
| Overview · "Unpaid invoices" → `/billing` | `api_list_invoices(p_organization_id, p_status)` | `billing.manage` at org (or facility access in the read path) | `not_authenticated`, `not_authorized`, `invalid_arguments` | `billing_core_test.sql` |
| `/schedule` slots | `api_get_available_slots(p_organization_id, …)` | availability engine + org scope; nav gate `availability.write` / `appointment.write` | `not_authenticated`, `not_authorized`, `invalid_arguments` | `appointment_booking_test.sql`, `availability_test.sql`, `slot_alternatives_test.sql` |
| `/worklist` | `api_get_clinician_worklist(p_organization_id)` — NULL fails closed with not_authorized/facility_required since MASTER-007 | clinician read at org; nav gate `encounter.write` | `not_authenticated`, `not_authorized` | `clinical_write_rpc_test.sql` |
| `/patients/[id]`, `/visits/[id]` | `api_get_patient_record`, `api_get_encounter_visit`, `api_get_clinician_summary` | consent + authorship at call time, never nav | `not_authenticated`, `not_authorized`, `patient_not_found` | `owner_decrypt_test.sql`, `patient_record_read_only_test.sql`, `auth_boundaries_security_test.sql` |
| `/billing`, `/billing/[id]` | `api_list_invoices`, `api_get_invoice` | `billing.manage` at org | `not_authenticated`, `not_authorized`, `invoice_not_found`, `invalid_arguments` | `billing_core_test.sql` |
| `/rails` | `api_get_rails_ledger(p_organization_id, …)` | `billing.manage` at org | `not_authenticated`, `not_authorized`, `invalid_amount`, `invoice_not_found` | `rails_ledger_test.sql` |
| `/lab/[orderId]` | `api_get_lab_order_detail`, `api_get_lab_results` | lab membership at org (`lab_technician` / `lab_admin`) | `not_authenticated`, `not_authorized`, `not_a_lab_member` | `lab_results_read_test.sql`, `lab_inbox_rls_test.sql` |
| `/pharmacy` prescriptions | `api_get_pharmacy_prescriptions` | `pharmacist` membership at org | `not_authenticated`, `not_authorized`, `not_a_pharmacy_member` | `pharmacy_inbox_rls_test.sql` |
| `/merge` | `api_find_patient_for_merge`, `api_has_permission` | `patient.merge` at org | `not_authenticated`, `not_authorized`, `invalid_argument`, `not_found` | `patient_merge_test.sql`, `auth_rls_test.sql` |
| `/operations` | `api_get_facility_state(p_organization_id)`, `api_list_incidents(p_organization_id, …)` | `staff.view` at org; management action needs `staff.manage` | `not_authenticated`, `not_authorized` | `operations_reads_test.sql` |
| `/sessions` | `api_list_my_sessions()` | own caller identity only; not tenant-scoped | `not_authenticated` | `session_revocation_test.sql` |
| `/outbox` (G-12) | `api_get_outbox_status()` | caller's own rows, scoped by facility currency | `not_authenticated`; no-membership rows are simply absent | `outbox_status_test.sql` (9 assertions) |
| Nav capability (C-6) | `api_get_my_dashboard_capabilities(p_organization_id)` | `auth.uid()` + active membership at the concrete org; 15 fixed route-name booleans | `not_authenticated`, `not_authorized` | `dashboard_capabilities_test.sql` (16 assertions); `read_limits_coverage_test.sql` (17) |
| Active-org switcher (C-7) | `api_get_my_facilities()` → `(organization_id, name, role)` | `auth.uid()` + active membership window; global super_admin expanded into explicit concrete org rows; no NULL org row | `not_authenticated` for no identity; inactive account returns no rows | `my_facilities_test.sql` (9 assertions); `read_limits_coverage_test.sql` (17) |

Notes on the two overview reads that are deliberately **not** single aggregate counters:
`api_get_lab_inbox` and `api_get_pharmacy_inbox` return the paged worklists their own desks use;
the overview counts them after the RPC succeeds. A role refused by the RPC sees "—", not zero
(`apps/hospital-web/src/app/page.tsx`).

## 3. Missing read models and named gaps

| Gap | What is missing | Exact refusal code a caller sees today | Status / evidence |
|---|---|---|---|
| C-6 (closed by this lane, uncommitted) | A nav capability read. `api_get_user_permissions(p_user_id, p_facility_id)` cannot serve: wrong scope argument (`p_facility_id`, not `p_organization_id`), `staff.view` gate refuses `lab_technician` / `lab_admin` / `pharmacist`, and lab/pharmacy gates are role-at-facility rather than permission rows. | `not_authorized` from `api_get_user_permissions`; new RPC returns `not_authenticated` / `not_authorized` | Migration `20261117000186` + `dashboard_capabilities_test.sql` (16/16). Delta-only proof, not the DB-20 gate. |
| G-12 (partial) | Read model exists (`api_get_outbox_status`), and the staff desk `/outbox` now renders it; remaining UI work is layout polish, not missing SQL. | No distinct code for another user's row — it is filtered out (`not_authenticated` only when there is no identity) | §14; `outbox_status_test.sql` (9), assertions 5–6 and 9. |
| C-7 (closed by this lane, uncommitted) | The self-membership read was missing; `overview/page.tsx` still reads `facilities` with `.limit(1)`. Added `api_get_my_facilities()` — caller from `auth.uid()`, active membership window, concrete orgs only. | `not_authenticated` for no identity; inactive account returns no rows | Migration `20261117000188` + `my_facilities_test.sql` (9/9). Delta-only proof, not the DB-20 gate. **Frontend still needs to adopt the RPC and remove `.limit(1)`** — no named test for that page change yet. |
| G-06 family-level consent | The merge pointer, RPCs and `/merge` desk ship; the resolver in clinician summary / care thread is deliberately absent. Adding it would read a duplicate's rows under a consent never granted for them. | `not_authorized` from the existing chart reads | `REMAINING.md`; needs a consent decision, not a new read model. |
| G-41 | Super-admin reach is measured (30 RPCs, 7 permissions), not narrowed. No new read model is proposed. | Varies by RPC; no single code | `docs/security/SUPER-ADMIN-REACH.md`. |
| Overview counters | No single "facility counts" RPC exists. Four per-desk reads are intentional so RLS decides visibility. | Per-source codes in §2 | `apps/hospital-web/src/app/page.tsx`; no named aggregate test — UNPROVEN by design, nothing to add. |

## 4. What this document does not claim

- No new SQL was written for this inventory; the C-6 migration belongs to the separate implementation task.
- No full clean-reset gate was run here. 04-database owns the `db reset` → `test db` proof.
- No claim of real-clinic behaviour: `REMAINING.md` records zero clinics, zero paying customers,
  zero usability sessions and no measured p95.
- Rate-limit ceilings, including the new capability read's 300/h bucket, remain unmeasured judgements.
