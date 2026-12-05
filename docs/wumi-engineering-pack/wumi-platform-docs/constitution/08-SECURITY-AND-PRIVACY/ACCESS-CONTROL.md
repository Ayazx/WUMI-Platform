# Access Control

Doc ID: WUMI-SEC-003 · v1.0 · Every statement verified against the local
database on 2026-11-07 (`pg_proc`, `pg_tables`, `pg_policies`).

## 1. The model in one sentence

A user's authority is resolved **at call time** from their membership, their
role's permission set, and any per-user override — never from a token claim.

## 2. Vocabulary

| Concept | Storage | Count today |
|---|---|---|
| Role | `authz.valid_roles` | 9 |
| Permission | `authz.permissions` | 13 |
| Role → permission default | `authz.role_permissions` | — |
| Per-user grant/deny | `authz.user_permission_overrides` (unique per user+permission+facility) | — |
| Coarse account status | `authz.user_coarse_roles.status` | `active` / `pending` / suspended |
| Facility membership | `public.facility_memberships` (role, facility_id, `NULL` = global) | — |

**Roles:** `patient`, `doctor`, `nurse`, `pharmacist`, `lab_technician`,
`lab_admin`, `clinic_admin`, `hospital_admin`, `super_admin`.

**Permissions:** `users.view`, `staff.view`, `staff.manage`, `audit.view`,
`appointment.write`, `availability.write`, `encounter.write`,
`observation.write`, `diagnostic_report.write`, `service_request.write`,
`medication_request.write`, `medication_dispense.write`, `billing.manage`,
`provenance.write`, `break_glass.access`.

## 3. Evaluation order (implemented in `authz.has_permission`)

1. No `auth.uid()` → **false**.
2. Resolve the effective role:
   - global check (`p_facility_id IS NULL`) → any membership;
   - scoped check → the membership at that facility, else a global membership
     (`facility_id IS NULL`, i.e. super_admin);
   - no relevant membership → **false**.
3. Role default from `role_permissions`.
4. Per-user `grant` override (global or matching facility) → true.
5. Per-user `deny` override → **false, and deny wins over grant** (PHI fail-safe).

`authz.is_active(user)` returns true only when `user_coarse_roles.status =
'active'`; a missing row is treated as `pending` (fail-closed).

## 4. Rules

- **AC-01** Authorization is a database concern. A UI gate is a courtesy, never
  a control (S-01).
- **AC-02** Never read a role from the JWT. `user_metadata` is client-writable.
- **AC-03** Every RPC that crosses a facility boundary takes
  `p_organization_id` and passes it to `has_permission(perm, facility)`.
- **AC-04** Deny beats grant. A deny override is the supported way to remove one
  capability from one person without changing their role.
- **AC-05** Suspension is `status != 'active'`, not deletion. It must take effect
  on the next RPC call; `authz.bump_perm_version_for_user` exists to invalidate
  cached authority.
- **AC-06** A permission change is an administrative act and is audited
  (`authz.admin_set_override`).
- **AC-07** Break-glass is rate-limited (3 per actor per rolling hour), requires
  a reason of at least 10 characters, requires `break_glass.access`, and is
  visible to the patient through `api_get_my_access_history`.
- **AC-08** Step-up authentication is required for dispensing; it records
  `step_up_requested/granted/denied` in `authz.security_events`.
- **AC-09** A patient session can read only its own rows: `is_patient_self`,
  `is_patient_proxy`, or an explicit consent scope. There is no "patient staff"
  hybrid role.
- **AC-10** A service-role connection is allowed only inside a `SECURITY DEFINER`
  function that performs its own authority check (ADR-0008).

## 5. Least privilege today — the honest table

| Role | Can | Should not be able to | Status |
|---|---|---|---|
| patient | own record, own consents, own vault | anything org-scoped | tested (`consent_rls`, `vault_boundary`) |
| doctor | encounter/observation/order/Rx, break-glass | org ledger, staff admin | tested (`billing_core` negative) |
| nurse | encounter/observation per policy | billing, dispense | partially tested |
| pharmacist | dispense (step-up) | prescribing, chart narrative | tested (`dispense_write_boundary`) |
| lab_technician | claim + result own facility | read other facilities' orders | tested (`lab_inbox_rls`) |
| lab_admin | lab write + facility view | clinical narrative | partially tested |
| clinic_admin | billing, staff.view | clinical write | verified in browser (`not_authorized` on lookup) |
| hospital_admin | billing, staff.manage | clinical write | partially tested |
| super_admin | everything, global | — | the blast radius of one stolen login |

## 6. Gaps (measured, not guessed)

| ID | Gap | Why it matters |
|---|---|---|
| G-30 | No per-IP or per-actor throttle on auth endpoints | credential stuffing; only `auth_attempts` is recorded |
| G-33 | No time-bound role (locum doctor, agency nurse) | a temporary hire keeps access forever |
| G-34 | No periodic access review artefact | R-02 mitigation has no evidence trail |
| G-19 | No staff-facing session revocation | a stolen device stays live until token expiry |
| G-35 | Only 3 search RPCs have explicit rate-limit tables | "rate limited" is per-feature, not platform-wide |
| G-36 | No permission-change diff view | an admin cannot see "who can do what" in one place |

## 7. Verification

Access control is only as good as its negative tests. Current count: 7 pgTAP
files assert a cross-actor or cross-tenant denial. The target is one negative
per RPC that reads or writes PHI or money — tracked in
`12-TEST-REGISTRY/SYSTEM-TEST-MATRIX.md` §4 and in G-02/G-29.
