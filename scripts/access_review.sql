-- ============================================================================
-- Wumi Health — monthly access review
--
--   psql "$DATABASE_URL" -f scripts/access_review.sql
--
-- Read-only. No writes, no temp tables, no session state left behind. Safe to run
-- against production; safe to run twice.
--
-- Why this exists: a membership row is the only thing that makes a person staff.
-- Nothing expires it automatically, nothing pages anybody when one is stale, and no
-- report in the product counts memberships by anything but their existence. So a
-- membership whose window has closed keeps saying "this person is staff" long after
-- it stopped granting anything: authz.has_permission reads the window, so the row is
-- refused at every layer, but it still appears in every count, and nothing sweeps it.
-- Section 2 is where those rows surface. See docs/operations/ACCESS-REVIEW.md for the
-- procedure that consumes this output.
--
-- One trap the output is built to make visible: authz.is_active — the status gate that
-- sits beside authz.has_permission in 95 RLS policies — reads authz.user_coarse_roles,
-- not the membership window. An expired row therefore still looks like an active
-- account to anything that only asks is_active. A reviewer closes the row; the code
-- does not.
--
-- "effective_now" mirrors the window test in authz.current_role_at and
-- authz.has_facility_access exactly:
--     valid_from <= now() AND (valid_until IS NULL OR valid_until > now())
-- A row that is not effective_now still exists, and is still a row a reviewer must
-- either delete (api_end_membership) or re-date.
--
-- "last audit activity" = the newest authz.audit_log row whose actor_uid is that
-- user. It is activity BY the user, not activity ON the membership (a membership
-- change is logged against the administrator who made it). NULL means the user has
-- never acted through an audited path. There is no index on actor_uid — the lookup
-- is one sequential scan of audit_log per membership, which is fine at review
-- cadence and is the reason this is a monthly script and not a live view.
-- ============================================================================

\setenv PAGER cat
\pset footer off

\echo ''
\echo '=========================================================================='
\echo 'SECTION 1 — EVERY MEMBERSHIP'
\echo '=========================================================================='

-- Every row in facility_memberships, whoever holds it, including the global
-- (facility_id IS NULL) super_admin membership. Sorted so that the rows a reviewer
-- must act on come first: not effective, then permanent, then the rest.
select
  fm.id                                                          as membership_id,
  u.email                                                        as email,
  coalesce(f.name, '(global — no facility)')                      as facility,
  fm.role,
  to_char(fm.valid_from  at time zone 'Asia/Karachi', 'YYYY-MM-DD HH24:MI') as valid_from,
  coalesce(to_char(fm.valid_until at time zone 'Asia/Karachi', 'YYYY-MM-DD HH24:MI'),
           '(permanent)')                                        as valid_until,
  case when fm.valid_from <= now() and (fm.valid_until is null or fm.valid_until > now())
       then 'yes' else 'NO' end                                  as effective_now,
  a.days_since_activity,
  a.last_activity_what
from public.facility_memberships fm
join auth.users u on u.id = fm.user_id
left join public.facilities f on f.id = fm.facility_id
left join lateral (
  select (now()::date - al.ts::date)                as days_since_activity,
         (al.table_name || '/' || al.action)        as last_activity_what
  from authz.audit_log al
  where al.actor_uid = fm.user_id
  order by al.ts desc
  limit 1
) a on true
order by (fm.valid_from <= now() and (fm.valid_until is null or fm.valid_until > now())) asc,
         (fm.valid_until is null) desc,
         u.email,
         f.name;

\echo ''
\echo '=========================================================================='
\echo 'SECTION 2A — WINDOW EXPIRED, ROW STILL PRESENT (sweep has not run)'
\echo '=========================================================================='
\echo 'They grant nothing — authz.has_permission reads the window, so every layer'
\echo 'refuses them. They are still a finding: the row says this person is staff, every'
\echo 'count includes them, and authz.is_active (the status gate beside has_permission'
\echo 'in 95 policies) reads user_coarse_roles, not the window. End each one with'
\echo 'api_end_membership(membership_id) or re-date it deliberately.'

select
  fm.id                                                          as membership_id,
  u.email                                                        as email,
  coalesce(f.name, '(global — no facility)')                      as facility,
  fm.role,
  to_char(fm.valid_until at time zone 'Asia/Karachi', 'YYYY-MM-DD HH24:MI') as expired_at,
  (now()::date - fm.valid_until::date)                            as days_expired,
  a.days_since_activity,
  a.last_activity_what
from public.facility_memberships fm
join auth.users u on u.id = fm.user_id
left join public.facilities f on f.id = fm.facility_id
left join lateral (
  select (now()::date - al.ts::date)                as days_since_activity,
         (al.table_name || '/' || al.action)        as last_activity_what
  from authz.audit_log al
  where al.actor_uid = fm.user_id
  order by al.ts desc
  limit 1
) a on true
where fm.valid_until is not null
  and fm.valid_until <= now()
order by fm.valid_until, u.email;

\echo ''
\echo '=========================================================================='
\echo 'SECTION 2B — PERMANENT MEMBERSHIPS (no valid_until; nobody must renew these)'
\echo '=========================================================================='
\echo 'A permanent membership is a decision that is never revisited. Every row below'
\echo 'is either correct-by-design (a founder, a service account) or a finding.'
\echo 'A permanent membership held by somebody who left is the most common real one.'

select
  fm.id                                                          as membership_id,
  u.email                                                        as email,
  coalesce(f.name, '(global — no facility)')                      as facility,
  fm.role,
  to_char(fm.valid_from at time zone 'Asia/Karachi', 'YYYY-MM-DD HH24:MI') as valid_from,
  a.days_since_activity,
  a.last_activity_what
from public.facility_memberships fm
join auth.users u on u.id = fm.user_id
left join public.facilities f on f.id = fm.facility_id
left join lateral (
  select (now()::date - al.ts::date)                as days_since_activity,
         (al.table_name || '/' || al.action)        as last_activity_what
  from authz.audit_log al
  where al.actor_uid = fm.user_id
  order by al.ts desc
  limit 1
) a on true
where fm.valid_until is null
order by u.email, f.name;

\echo ''
\echo '=========================================================================='
\echo 'SECTION 3 — TOTALS (for the review record)'
\echo '=========================================================================='

select
  (select count(*) from public.facility_memberships)                              as memberships_total,
  (select count(*) from public.facility_memberships where valid_until is null)    as permanent,
  (select count(*) from public.facility_memberships
    where valid_until is not null and valid_until <= now())                       as expired_still_present,
  (select count(*) from public.facility_memberships where facility_id is null)    as global_memberships,
  (select count(*) from public.facility_memberships where role = 'super_admin')   as super_admin_rows;
