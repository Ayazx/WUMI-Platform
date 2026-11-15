# Access review — a monthly procedure

**Status:** procedure, not a control. Nothing schedules it, nothing enforces it, no build
fails when it is skipped, and no finding below is blocked by the system — each is closed by
a person calling an RPC. **Script:** `scripts/access_review.sql` (`wumi-platform`).
**Gap:** G-34. **Last run:** 2026-11-15, head `20261115000158` — 8 memberships, 8
permanent, 0 expired-but-present, 1 global `super_admin`, no finding.

## Who runs it, when

The current `super_admin`, or the other founder when that person's own membership is under
review. Never one person alone: the reviewer runs the script, a second person reads the
output before anything changes, and the record is the output plus the decision — not a
summary from memory. Monthly on the first working day, and within 24 hours of a departure,
a new `super_admin`, a role change on a `super_admin` row, or any authorization incident.

It runs as the **database owner**, not as the app: `authz.audit_log` has row security on
with zero policies and `auth.users` is not exposed through PostgREST, so an anon or
authenticated key cannot read the report at all.

```sh
psql "$DATABASE_URL" -f scripts/access_review.sql > access-review-$(date +%Y-%m).txt
```

Section 1 is every membership; 2A is windows that expired with the row still present; 2B is
memberships with no `valid_until`; 3 is the totals. `effective_now` uses the same predicate
as `authz.current_role_at`, so a row the script calls ineffective grants nothing through
`authz.has_permission`.

## What looks wrong

| Finding | Why it matters | What to do |
|---|---|---|
| **Permanent membership for someone who left** (2B: no `valid_until`, activity blank or old) | Nothing expires a permanent row. They keep every permission of their role until someone deletes it | `api_end_membership(membership_id)` — deletes the row, writes `membership_history` with reason and actor. Then disable the auth user: the membership is the app's half of a departure |
| **Two `super_admin` rows** (`super_admin_rows` > 1) | The role matches *any* facility and can administer every user in every tenant — two unmeasured blast radii (`docs/security/SUPER-ADMIN-REACH.md`) | Keep the standing one, `api_end_membership` the other. A second is legitimate only for a named, dated purpose: record it and its removal date in the review note |
| **A clinician holding `staff.manage`** (a `doctor`/`nurse` whose role grants it, or a `grant` override) | `staff.manage` writes memberships. The person who treats patients also decides who may — separation of duties is gone | `api_change_membership_role`, or `api_admin_clear_override` if it came from an override. If deliberate (a solo clinic), write that down here instead of leaving it looking like a mistake |
| **No audit activity in 90 days** (`days_since_activity` null or > 90) | Dormant access: either they left and the row was never closed, or it is a spare nobody watches | Ask the facility lead one question: does this person still work here. No → `api_end_membership`. Yes → nothing to do, and say so |
| **Window expired, row still present** (2A non-empty) | Nothing sweeps `valid_until`. `authz.has_permission` already refuses it, so it grants nothing — but it still counts as a member in every report, and `authz.is_active` (the status gate beside it in 95 policies) does not read the window | `api_end_membership`. There is no re-date RPC: to extend somebody, end the row and `api_add_membership` with the right window |
| **A new global membership** (facility reads `(global — no facility)`) | `facility_id IS NULL` matches every facility. If it is not the standing `super_admin`, it is the finding of the month | Confirm who created it and why (`membership_history`, `authz.audit_log`), then end it if not |

The checks, as run:

```sql
select count(*) from public.facility_memberships where role = 'super_admin';
select u.email, fm.role from public.facility_memberships fm join auth.users u on u.id = fm.user_id
  join authz.role_permissions rp on rp.role = fm.role and rp.permission = 'staff.manage'
 where fm.role in ('doctor','nurse');
select u.email, o.effect, o.facility_id from authz.user_permission_overrides o
  join auth.users u on u.id = o.user_id where o.permission = 'staff.manage';
select u.email, fm.role, max(al.ts) from public.facility_memberships fm
  join auth.users u on u.id = fm.user_id
  left join authz.audit_log al on al.actor_uid = fm.user_id
 group by 1,2 having max(al.ts) is null or max(al.ts) < now() - interval '90 days';
```

On a fresh seed the last check returns four rows — seeded accounts that have never acted.
That is noise, not a finding, and it is why the check asks a question rather than closing
the row.

## Where the result is filed

- **Full output is not committed.** It names staff and a repository is the wrong place for a
  staff directory: file it in the access-review folder of the operations store / data room,
  one file per month, `access-review-YYYY-MM.txt`.
- **What is committed** is the record below — one row per review, no names, no emails. That
  is what a regulator reads; the file is what proves it was run.

| Month | Reviewer | Second reader | Memberships | Permanent | Expired | Findings | Closed |
|---|---|---|---|---|---|---|---|
| 2026-11 | *(super_admin)* | *(other founder)* | 8 | 8 | 0 | 0 | — |

## What nothing enforces

- Nothing runs this on a schedule. A month can be skipped and no test fails.
- Nothing refuses a membership write because the review is overdue.
- Nothing requires two people: zero `api_*` RPCs take an approver argument, so one
  `staff.manage` holder can end a colleague's membership, and one `super_admin` can do it at
  any facility.
- The script sees memberships, not departures. Someone who left whose
  `user_coarse_roles.status` is still `active` and whose last activity was yesterday looks
  healthy in every column. Only the facility lead knows.
- It cannot see a membership already deleted — that is `membership_history` (ending, reason,
  actor). Read it beside the output.
