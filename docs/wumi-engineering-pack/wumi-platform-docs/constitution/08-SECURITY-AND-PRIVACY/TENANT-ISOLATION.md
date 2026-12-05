# Tenant Isolation

Doc ID: WUMI-SEC-005 · v1.0 · Verified 2026-11-07.

## 1. The distinction that decides everything

**The clinical record is patient-scoped, not facility-scoped. Access is
facility-scoped.**

A patient treated at two hospitals has one longitudinal record
(`supabase/tests/fhir_schema_test.sql` REC-02 asserts a cross-facility
aggregation). What stops hospital B from reading hospital A's notes is not
partitioning — it is consent plus membership.

That is the correct model for patient-held records, and it means isolation is
enforced on the **read path**, not on the storage path. Any design that assumes
"row belongs to a facility" is wrong here.

## 2. Isolation layers

| Layer | Mechanism | Enforced where |
|---|---|---|
| Row visibility | RLS policies per table (102 total) | PostgreSQL |
| Cross-facility RPC | `p_organization_id` argument + `has_permission(perm, facility)` | `api_*` function body |
| Patient access | `authz.has_patient_access(patient, facility)` — consent, break-glass, or self | function + RLS |
| Inbox scoping | lab/pharmacy RPCs scope to the caller's own facility | function body |
| Ledger scoping | `api_list_invoices` requires `billing.manage` at the facility | function body |
| Global role | `facility_memberships.facility_id IS NULL` matches every facility | `has_permission` |

## 3. Rules

- **TI-01** A `NULL` organization is `invalid_argument`, never "all facilities"
  (R-04). This is the single most common isolation bug and it is a rule because
  it has already been a defect.
- **TI-02** A cross-facility read MUST be a function, never a table policy that
  silently widens.
- **TI-03** A patient-scoped read MUST resolve consent at call time
  (`has_open_posture_access`, `has_category_consent`), not at login.
- **TI-04** `facility_id IS NULL` is reserved for `super_admin`. Granting it to
  any other role is a security incident, not a configuration choice.
- **TI-05** Every new cross-facility RPC ships a negative test: actor at
  facility A, data at facility B, expect zero rows or `not_authorized`.
- **TI-06** An inbox item (order, prescription) is visible only to a facility
  that holds it or is explicitly targeted by it.
- **TI-07** An integration adapter authenticates as itself and is scoped to one
  facility; it cannot read another tenant's rows even with its own credential.

## 4. Verified negatives (the evidence that isolation works)

| Test file | Asserts |
|---|---|
| `consent_rls_test.sql` | a provider without consent sees nothing |
| `vault_boundary_test.sql` | a patient cannot read another patient's vault items |
| `lab_inbox_rls_test.sql` | a lab at facility A cannot see facility B's orders |
| `pharmacy_inbox_rls_test.sql` | same for prescriptions |
| `auth_rls_test.sql` | role/permission boundaries on profiles and memberships |
| `billing_core_test.sql` | a patient cannot list the organisation ledger |
| `appointment_write_boundary_test.sql` | a patient cannot write another's appointment |
| `fhir_schema_test.sql` | cross-actor SELECT without the bypass flag returns 0 rows |

That is 8 of 52 files. Coverage is real but partial: 127 RPCs exist and the
target is one negative per PHI/money RPC (G-02).

## 5. Known gaps

| ID | Gap | Impact |
|---|---|---|
| G-37 | No test asserts that a *new* RPC cannot omit `p_organization_id` | a future RPC could widen silently |
| G-38 | `facility_memberships` writes are policy-governed but not RPC-governed | a compromised admin token could insert a membership row directly |
| G-39 | No cross-tenant audit report ("who read outside their facility") | detection, not prevention |
| G-40 | No tenant-level key separation (E-06) | one key compromise spans tenants |
| G-41 | Super-admin blast radius is unbounded | one stolen login = every tenant |

## 6. Acceptance for "tenant isolation is done" (not yet met)

1. Every PHI/money RPC has a negative cross-tenant test (G-02).
2. A schema-level gate fails a migration that adds a cross-facility RPC without
   `p_organization_id` (G-37).
3. Membership writes go through an audited RPC (G-38).
4. A monthly report lists every read whose facility differs from the actor's
   (G-39).
5. Per-tenant key separation exists (E-06) or the risk is formally accepted by
   the founder in writing.
