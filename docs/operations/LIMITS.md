# Limits — what is throttled, and why that number

Measured 2026-11-17. Every ceiling below is **judgement, not measurement**. No clinic has
used this system yet, so there is no traffic to fit a curve to. Each number is high enough
that a person doing their job never sees it and low enough that a loop cannot walk the
database. Treat them as first numbers to revisit after real sessions, not as tuned SLOs.

## The mechanism, in one paragraph

One shared limiter, `authz.rate_limit(bucket, limit, window_seconds)`, lives in `public.rate_limit_counters`
(`…157`). It uses an epoch-anchored window and an atomic `INSERT … ON CONFLICT … DO UPDATE`, so two
concurrent callers cannot race past a ceiling. **Writes** need no per-function work: one `BEFORE INSERT
OR UPDATE` trigger on all 63 public tables charges `db_write` 240/min per caller (`…158`). **Reads**
have no database hook — PostgREST's pre-request hook was tried and never fired (`ADR-0013`) — so each
read asks for its own budget. `…168` did the seven most expensive; `…178` did the remaining 46
client-callable reads by wrapping them. A caller over any budget gets `P0001 rate_limited`.

There is **no role bypass**. A `super_admin` has an `auth.uid()` like a doctor and is charged on every
wrapped function; `read_limits_coverage_test.sql` asserts this. The limiter skips only callers with no
identity at all (seed, cron, pgTAP fixtures) — that is infrastructure, not a role.

## Budgets, per caller, per rolling hour

| Bucket | Ceiling | Functions (`api_` prefix omitted) |
|---|---|---|
| `perm_check` | 2000/h | `has_permission`, `get_user_role`, `get_perm_version`, `has_vault_pin` |
| `perm_catalog` | 300/h | `get_permission_catalog`, `get_access_matrix`, `get_user_permissions`, `list_admin_users`, `list_processors` |
| `auth_stepup` | 60/h | `verify_password` |
| `patient_self_read` | 300/h | `get_my_medical_info`, `get_my_trend_series`, `get_my_access_history`, `list_my_consents`, `list_my_notifications`, `list_my_sessions`, `list_booking_subjects` |
| `clinical_read` | 600/h | `get_encounter_visit`, `list_encounter_attachments`, `resolve_card_token`, `resolve_provider_badge`, `find_patient_for_merge`, `list_merged_into`, `get_lineage` |
| `staff_inbox` | 600/h | `get_lab_inbox`, `get_lab_results`, `get_lab_result_draft`, `get_lab_specimen`, `get_pharmacy_inbox`, `get_pharmacy_prescriptions`, `get_dispense_draft`, `list_lab_facilities`, `list_pharmacy_facilities` |
| `scheduling_read` | 600/h | `get_appointment_labels`, `get_availability_editor`, `get_closed_days` |
| `ops_read` | 600/h | `get_facility_state`, `list_incidents`, `list_identity_services`, `list_service_catalog` |
| `staff_state_change` | 300/h | `admin_set_override`, `record_security_event`, `revoke_consent`, `approve_consent_request`, `accept_service_request`, `accept_medication_request` |

From `…168`: `chart_read` 600/h · `patient_lookup` 120/h · `my_record`, `my_timeline`, `my_trends`,
`slot_read` 300/h each · `code_search` 600/h. Type-ahead and chart reads are deliberately the highest
because they are chatty by nature; the lookup is lowest because a desk looks a patient up a handful of
times per arrival. Writes: `db_write` 240/**minute**.

`staff_state_change` functions are also charged by the write trigger. That is intentional: these are
wrapped because they are in the client-callable read queue the counter reports, not because a second
charge was wanted. They are the exception to "one write, one charge"; the genuinely writing RPCs
(`api_dispense_medication`, etc.) were left on the trigger alone, and the test asserts that.

## The three functions that are deliberately not wrapped

Pinned with a reason and a name in `authz.rate_limit_exemptions()` (`…179`). There is no blanket
exemption: the gate fails if the pinned set grows, shrinks, or goes stale.

| Function | Why it cannot use this limiter | Existing control |
|---|---|---|
| `api_record_login_attempt` | pre-auth, `anon` may call; `auth.uid()` is NULL before sign-in, so a wrapper would turn every login into `not_authenticated` | per-email row in `authz.auth_attempts`: backoff at 4 and 6, 15-minute lockout at 10, 30-minute decay |
| `api_record_reset_attempt` | same identity problem | per-email row in `authz.auth_attempts`: 3/hour then a 1-hour lockout |
| `api_list_specialties` | pre-auth reference catalogue; a small fixed row set, no patient or user data, and no `auth.uid()` to key on. A shared anon bucket would let one caller lock every pre-login screen out | bounded by table size; revisit if it grows or becomes user-scoped |

A per-email credential-stuffing defence is the right control for the first two; a per-session budget
is not a substitute. Wrapping them would have been a downgrade dressed as coverage.

## The gate

```sql
select authz.rate_limit_coverage_gate();   -- silence = pass; P0001 names any offender
select * from authz.rate_limit_exemptions();
select * from authz.rate_limit_unwired();  -- raw measure; 97 writing + 3 reading after …179
```

The gate checks both directions: no unwired **client-callable read** outside the pinned set, and no
pin that has since become wired (a dead exemption). It filters to reads because the 97 writing entries
in `rate_limit_unwired()` are already charged by the trigger — wrapping them would double-charge a
clinician for one write. `read_limits_coverage_test.sql` holds 17 pgTAP assertions: the N+1th call
raises `rate_limited`, two users do not share a budget, a super-admin is not exempt, signatures carry
the original parameter names and defaults, and the gate passes.

## Refusal copy

`rate_limited` is an API contract code (`P0001`). The workstation sentence in
`apps/hospital-web/src/lib/errors.ts` now reads "Too many requests from this account in this window.
Nothing further was read or written. Wait until the window ends, then try once more." The older copy
spoke only of searches and was widened in the shared-file pass of this program.

## How to see it working

On a freshly reset database, sign in as a seeded doctor, open a patient chart repeatedly without a
pause and the 601st chart open in the hour is refused with `rate_limited`; the counter row is
`select * from public.rate_limit_counters where bucket = 'chart_read'`. For a fast proof that does not
need 600 calls, run `read_limits_coverage_test.sql` — it preloads a bucket to its ceiling and asserts
the next call is refused.
