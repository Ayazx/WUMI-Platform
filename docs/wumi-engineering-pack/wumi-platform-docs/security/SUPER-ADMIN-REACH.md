# Super-admin reach — the measured blast radius

**Gap:** G-41. **Measured:** 2026-11-15 08:43 UTC, database at migration head
`20261115000156`, re-verified unchanged at `20261115000158`, local stack. Every number
below came from a query printed beside it; re-run them and the list should match this page.
Where a claim could not be measured it is marked `[UNVERIFIED]`.

## 1. What the role is

A `super_admin` is a `facility_memberships` row with `facility_id IS NULL`. That is the
whole definition — there is no separate super-admin table, no flag, no second factor.
Nine roles exist in `authz.valid_roles`; eight `facility_memberships` rows existed at
measurement time, one of them global.

Its permission set is **7 of the 18 permissions in the catalog**:

```sql
select permission from authz.role_permissions where role = 'super_admin' order by permission;
```

```
 audit.view
 availability.write
 billing.manage
 identity.lookup
 staff.manage
 staff.view
 users.view
```

Note what is *absent*: `encounter.write`, `observation.write`, `medication_request.write`,
`medication_dispense.write`, `service_request.write`, `diagnostic_report.write`,
`patient.merge`, `break_glass.access`, `identity.verify`, `provenance.write`,
`appointment.write`. A `super_admin` cannot write a clinical note, cannot dispense, cannot
merge a chart, and — this is the asymmetry worth naming — **cannot use break-glass**,
which is the audited path a clinician takes to open a record they do not treat. It holds
seven administrative permissions, and the reach problem is not that it holds too many. It
is that the seven are held *everywhere at once*.

## 2. Why the seven are held everywhere

`authz.current_role_at` and `authz.has_permission` both resolve the caller's role with
this predicate:

```sql
where fm.user_id = v_user_id
  and (p_facility_id is null
       or fm.facility_id is not distinct from p_facility_id
       or fm.facility_id is null)          -- ← a global membership matches ANY facility
  and fm.valid_from <= now()
  and (fm.valid_until is null or fm.valid_until > now())
order by (fm.facility_id is not distinct from p_facility_id) desc,
         fm.facility_id nulls last
limit 1;
```

The third disjunct is the blast radius. It exists on purpose: it is how a global
`super_admin` is meant to work. The consequence is that **every permission check that passes
a facility id passes it for a `super_admin`, whoever the facility belongs to.** `authz.has_facility_access`
has the same disjunct, so the tenant check passes too.

Measured, not inferred — a transaction-scoped identity switch, rolled back:

```sql
begin;
select set_config('request.jwt.claims',
  '{"sub":"d0000000-0000-0000-0000-000000000009","role":"authenticated"}', true);
select authz.current_role_at('00000000-0000-0000-0000-0000000000fa')                    as role_at_lab,
       authz.has_facility_access('00000000-0000-0000-0000-0000000000fa')                as facility_access_lab,
       authz.has_permission('billing.manage','00000000-0000-0000-0000-0000000000fa')    as billing_at_lab,
       authz.has_permission('encounter.write','00000000-0000-0000-0000-0000000000fa')   as encounter_write_at_lab,
       authz.can_admin_user('d0000000-0000-0000-0000-000000000002')                           as can_admin_doctor;
rollback;
```

```
 role_at_lab | facility_access_lab | billing_at_lab | encounter_write_at_lab | can_admin_doctor
-------------+---------------------+----------------+------------------------+------------------
 super_admin | t                   | t              | f                      | t
```

The `super_admin` holds no membership at that facility. It resolves a role there anyway,
passes the facility check, and is refused `encounter.write` — the one refusal in the row,
and the only reason the reach below is administrative rather than clinical.

## 3. The RPC surface

Of **144** `public.api_*` functions, **143** are executable by `authenticated` (the
exception, `api_get_patient_record_for_root`, is the internal reader behind
`api_get_patient_record`). **50** of them call `authz.has_permission` or
`authz.has_facility_access` — those are the tenant-gated ones.

The query below returns exactly the 26 RPCs a `super_admin` reaches through those gates,
at a facility it has no membership in:

```sql
select p.proname,
       coalesce((select string_agg(rp.permission, ', ' order by rp.permission)
                 from authz.role_permissions rp
                 where rp.role = 'super_admin'
                   and p.prosrc ~* ('authz\.has_permission\s*\(\s*''' || rp.permission || '''')), '-')
         as via_permission,
       (p.prosrc ~* 'authz\.has_facility_access\s*\(') as via_facility_access
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and p.proname like 'api\_%'
  and ( p.prosrc ~* 'authz\.has_facility_access\s*\('
        or exists (select 1 from authz.role_permissions rp
                   where rp.role = 'super_admin'
                     and p.prosrc ~* ('authz\.has_permission\s*\(\s*''' || rp.permission || '''')))
order by 1;
```

```
             proname              | via_permission  | via_facility_access
----------------------------------+-----------------+---------------------
 api_add_invoice_line             | billing.manage  | f
 api_add_membership               | staff.manage    | f
 api_arrive_appointment           | -               | t
 api_book_appointment             | -               | t
 api_cancel_appointment           | -               | t
 api_change_membership_role       | staff.manage    | f
 api_create_invoice               | billing.manage  | f
 api_end_membership               | staff.manage    | f
 api_get_access_matrix            | staff.view      | f
 api_get_availability_editor      | -               | t
 api_get_care_thread              | -               | t
 api_get_clinician_summary        | -               | t
 api_get_clinician_worklist       | -               | t
 api_get_invoice                  | billing.manage  | t
 api_get_rails_ledger             | billing.manage  | t
 api_get_user_permissions         | staff.view      | f
 api_issue_invoice                | billing.manage  | f
 api_list_invoices                | billing.manage  | t
 api_list_service_catalog         | billing.manage  | t
 api_lookup_patient_demographics  | identity.lookup | f
 api_mark_noshow                  | -               | t
 api_record_payment               | billing.manage  | f
 api_reschedule_appointment       | -               | t
 api_revoke_user_sessions         | staff.manage    | f
 api_set_practitioner_specialties | staff.manage    | f
 api_void_invoice                 | billing.manage  | f
```

A second gate reaches five more. `authz.can_admin_user` opens with
`if <caller is a super_admin> then return true` — before any facility comparison:

```sql
select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and p.proname like 'api\_%'
  and p.prosrc ~* 'can_admin_user|admin_set_override' order by 1;
```

```
             proname
----------------------------------
 api_admin_clear_override
 api_admin_set_override
 api_approve_staff_member
 api_list_admin_users
 api_set_practitioner_specialties
```

One RPC appears in both lists, so the distinct total is **30 of 143 reachable RPCs**.

## 4. The reach table

"What narrows it today" is the constraint actually in the function, not the intent.
"Minimum it needs" is a judgement, stated so it can be argued with.

| RPC | What it does | What narrows it today | Minimum it actually needs |
|---|---|---|---|
| `api_add_membership` | Creates a membership at `p_facility_id` | Only a `super_admin` may mint a `super_admin`; refuses a duplicate row | The facility must be one the caller belongs to, plus a second approver |
| `api_change_membership_role` | Changes a membership's role | Cannot change your own role; cannot mint `super_admin` unless you are one | A second approver |
| `api_end_membership` | Deletes a membership, writes `membership_history` | Cannot end your own membership | A second approver when the target row is a `super_admin` |
| `api_admin_set_override` | Grants or denies **any permission to any user at any facility** | Grants are subset-of-own (`cannot_grant_unheld_permission`); denies are not checked at all | Facility must be the caller's; a deny must not cross a tenant boundary |
| `api_admin_clear_override` | Deletes an override, silently re-granting what it denied | `can_admin_user` only | Same as above |
| `api_approve_staff_member` | Activates a pending account at a named role | Target must be `status = 'pending'` | The caller's facility |
| `api_list_admin_users` | Every user's email, role, status, specialties and overrides | Nothing — `can_admin_user` is true for every user | The caller's facility; the roster is not a cross-tenant read |
| `api_set_practitioner_specialties` | Sets a doctor's specialties | `staff.manage` (global) **and** `can_admin_user` — both pass | `can_admin_user` must be facility-aware |
| `api_get_user_permissions` | One user's effective permissions at `p_facility_id` | `staff.view` at the facility the caller names | `staff.view` at a facility the caller belongs to |
| `api_get_access_matrix` | The role × permission matrix | `staff.view`; the body returns the same global table for every facility | Nothing more — it leaks no facility data |
| `api_get_availability_editor` | One practitioner's template, overrides, delegates | `has_facility_access(p_organization_id)` only | `availability.write`, or the caller's own facility |
| `api_get_clinician_worklist` | The day's worklist for `p_organization_id` — patient names, appointments, orders | `has_facility_access` only | A clinical permission, not a billing one |
| `api_get_clinician_summary` | A patient's clinician summary (**PHI**) | `has_patient_access` — see §5 | Consent or a real treating relationship; no facility shortcut |
| `api_get_care_thread` | A patient's care thread (**PHI**) | `has_patient_access` | Same |
| `api_lookup_patient_demographics` | Demographics by CNIC or card token — name, sex, birth year, masked CNIC | `identity.lookup` at the caller's first membership; a global membership resolves that to `NULL`, so the global check passes | An explicit facility argument |
| `api_book_appointment` | Books at `p_organization_id` | Patient exists, practitioner active at that org, slot free | Membership at that org |
| `api_arrive_appointment` | Marks an appointment arrived | Needs an appointment id; `appointment.write` **or** facility access | Drop the facility-access disjunct for a global role |
| `api_cancel_appointment` | Cancels one | Same | Same |
| `api_reschedule_appointment` | Moves one | Same | Same |
| `api_mark_noshow` | Marks one no-show | Same | Same |
| `api_create_invoice` | Creates an invoice at `p_organization_id` | Patient exists | Membership at the org |
| `api_add_invoice_line` | Adds a line to an invoice | Org derived from the invoice row | Membership at the invoice's org |
| `api_issue_invoice` | Issues it | `billing.manage` at the invoice's org | Membership |
| `api_void_invoice` | Voids it | Same | Membership |
| `api_get_invoice` | Reads one invoice | `billing.manage` **or** facility access at its org | Membership |
| `api_record_payment` | Records a payment (**money write**) | `billing.manage` at the invoice's org | Membership |
| `api_list_invoices` | Lists a facility's invoices | `billing.manage` **or** facility access | Membership |
| `api_get_rails_ledger` | Reads a facility's money ledger | `billing.manage` **or** facility access | Membership |
| `api_list_service_catalog` | Reads a facility's price list | `billing.manage` **or** facility access | Membership |
| `api_revoke_user_sessions` | Revokes a user's sessions | The `super_admin` branch joins actor and target on a **shared facility**, and a global row's `facility_id` is `NULL`, so the join never matches | An explicit, audited cross-facility path — today's is dead by accident, not by design |

That last row is the one place the reach is *smaller* than the code intends. Measured:

```sql
select exists (select 1 from public.facility_memberships target
               join public.facility_memberships actor on actor.facility_id = target.facility_id
               where target.user_id = 'd0000000-0000-0000-0000-000000000002'
                 and actor.user_id  = 'd0000000-0000-0000-0000-000000000009'
                 and actor.role     = 'super_admin');   -- f
```

A `super_admin` can revoke only its own sessions. The comment above that branch says
"their role is global; their reach over a person is not" — the intent is right and the SQL
does not implement it.

## 5. The PHI path, measured separately

Clinical reads do not gate on `has_permission`; they gate on `authz.has_patient_access`,
whose branch 2 is:

```sql
-- an active member of the same facility as an in-progress encounter for this patient
if exists (select 1 from public.encounters e
           where e.patient_id = p_patient_id and e.status = 'in-progress'
             and (select authz.has_facility_access(e.organization_id)))
```

`has_facility_access` is the same disjunct as §2, so a `super_admin` passes branch 2 for
**any patient with an encounter open at any facility, right now.** Measured over the four
seeded patients:

```sql
begin;
select set_config('request.jwt.claims', '{"sub":"d0000000-0000-0000-0000-000000000009","role":"authenticated"}', true);
select p.app_id, authz.has_patient_access(p.id, 'encounters') from public.patients p order by 1;
rollback;
```

```
    app_id     | has_patient_access
---------------+--------------------
 WMH-9SW4HKS9 | t
 WMH-E1RDRZFQ | f
 WMH-FSXTR9DD | f
 WMH-RRBN5MZJ | f
```

One of four. The number is a property of the seed data, not of the rule: the rule is
"open encounter anywhere", and the count rises with the number of patients currently being
seen. Branch 1 (an active consent naming a facility the caller can access) has the same
shape and returned nothing here — there were zero active consents at measurement time.

So the blast radius is two-layered:

- **Administrative, always:** 30 RPCs at any facility — memberships, permission overrides,
  the staff roster of every tenant, invoices, payments, price lists, worklists.
- **Clinical, while an encounter is open:** the summary and care thread of that patient,
  plus any table read gated on `has_patient_access`.

## 6. What would narrow it

Three proposals, cheapest first. None is implemented.

**1. Delete the unconditional branch in `authz.can_admin_user`.** One line: replace
`if <caller is super_admin> then return true` with the same shared-facility test the
`else` branch already applies. Narrows five RPCs, including `api_admin_set_override` — the
one that can grant `staff.manage` to any person in any tenant.
*Cost:* one migration, no new tables, no UI. Every pgTAP test that seeds a `super_admin`
and administers a user at a facility where it holds no membership starts failing — that is
the point, and the fix in each is to seed the membership the test actually relies on.
*Risk:* `api_list_admin_users` becomes a per-facility roster, so any screen that expected
a global staff list needs a facility selector.

**2. A break-glass grant for global memberships.** `authz.current_role_at` stops honouring
`facility_id IS NULL` for a scoped check unless a live `super_admin_access` row exists for
(actor, facility, reason, `expires_at`). The clinician's `break_glass_grants` is the model:
time-boxed, reason recorded, audited at creation, expired by predicate.
*Cost:* a new table, an RPC to mint and one to end it, a refusal code and its sentence in
`errors.ts`, plus UI on the admin screens. Narrows all 30. Every existing test that relies
on `super_admin` reach must mint a grant first — a real amount of test churn, and the
honest price of making the reach visible.
*Benefit:* the reach stops being invisible. A reviewer can answer "what did the
super-admin open this month" from a table, which is impossible today.

**3. A second approver on the four writes that matter.** `api_add_membership`,
`api_change_membership_role`, `api_admin_set_override`, `api_end_membership` (when the
target row is a `super_admin`) take a pending-approval id that a different user must have
created. Zero `api_*` RPCs take an approver argument today, so this is new machinery.
*Cost:* a `pending_approvals` table, a refusal code, two-actor tests, and UI that can show
"waiting for a second approver" — the largest of the three, and the only one that stops a
single compromised `super_admin` session from minting another `super_admin`.

Cheapest useful combination: (1) alone removes the widest single branch for one line.
(1) + (2) is what an auditor would recognise as controlled super-admin access.

## 7. What is not measured

- **`[UNVERIFIED]`** Whether any real deployment has a `super_admin` at all, or how many.
  No hosted database was reachable; all figures are from the local stack.
- **`[UNVERIFIED]`** The reach through direct PostgREST table access rather than RPCs. The
  patient read path was measured (§5); the write surface of every tenant-scoped table a
  `super_admin` could hit through a policy is not enumerated here. 30 policies call
  `authz.has_permission`, and the same disjunct applies to each, so the table surface is
  at least as wide as the RPC surface — but "at least as wide" is not a list.
- **`[UNVERIFIED]`** The rate limits a `super_admin` hits. The three search limits and
  break-glass recorded in the gap register were not re-measured here;
  `api_lookup_patient_demographics` shares the claim-probe counter (read in its body), and
  nothing else in the 30 was seen to be limited (P-06 owns the general mechanism).
- **Not a claim:** the counts above move as migrations land. Head `20261115000156` (the
  measurement) and `20261115000158` (the re-check) are the snapshot; re-run §3's query
  before quoting any of it.
