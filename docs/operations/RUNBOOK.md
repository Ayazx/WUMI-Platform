# Runbook — what a human does when something is wrong

**Status:** written 2026-11-15 · P-07 · gaps G-52, G-53, G-54
**Honest scope:** every command here is verified against the *local stack only*. There is no hosted
environment yet (G-05 wall), no paging tool wired, and no on-call person. What this document is, is the
procedure a person follows; what it is not, is an automated alerting pipeline.

## 1. Freeze a facility (G-52)

When writes at a facility are making a problem worse — a suspected charging bug, a duplicate-merge
runaway, anything that corrupts as it runs — stop the writes without stopping the clinic's ability to
read.

**On the workstation:** `/operations` → "Stop all writes". The reason field is required, and the
screen shows the same state a SQL caller would read back.

**From SQL:**

```sql
select public.api_set_facility_freeze(
  '<facility uuid>',
  true,
  '<what you observed and why writes must stop>'   -- required; an unexplained freeze is refused
);
```

What happens:

- **Every write at that facility is refused** with `facility_frozen`, at the table, whichever RPC made
  it — the check lives in `authz.rate_limit_write()`, the shared BEFORE-trigger on all 63 public tables
  (migration `…161`). The frozen facility is resolved from the row being written, so a client writing
  *into* the facility is stopped even if the caller belongs to a different one.
- **Reads keep working.** A frozen clinic can still open charts during the incident — that is the point.
- **Permissions are untouched.** Nobody lost a role; this is an operational stop, and unfreezing restores
  writes with no re-granting.
- **The freeze itself is audited** (`authz.audit_log`, table `facility_freezes`).

Who may do it: an administrator (`clinic_admin` / `hospital_admin`) at that facility, or a super_admin
for any facility. A doctor cannot. Freezing without a reason is refused (`freeze_reason_required`).

Unfreeze — same call, `false`, with the resolution as the reason:

```sql
select public.api_set_facility_freeze('<facility uuid>', false, '<what was found and resolved>');
```

Known limitation, stated: **a frozen facility's own administrator can unfreeze**, which means the
containment is only as trustworthy as the facility's own staff mid-incident. If the incident *is* a
rogue administrator, the freeze must be applied and held by a super_admin instead. There is no
separation of duties on unfreeze yet — flagged as a deliberate gap.

The screen reads the current state through `api_get_facility_state(facility)`, which reports the
newest freeze row — `frozen = false` after a lift, with the reason it was lifted.

## 2. Record the incident (G-54)

**On the workstation:** `/operations` lists open incidents (sev1 first), acknowledges with one button,
and resolves with a summary. The list is `api_list_incidents(facility, open_only)`.

**From SQL:**

```sql
select public.api_log_incident('<facility uuid>', 'sev2', '<one-line title>');
select public.api_acknowledge_incident('<incident id>');
select public.api_resolve_incident('<incident id>', '<what actually happened>');
```

Severities: `sev1` (data loss or cross-patient exposure), `sev2` (a feature is wrong for real users),
`sev3` (cosmetic or a single user).

**No PHI in the incident row.** Reference the patient by chart/app id in the ticket system, never by
record id here. The incidents table holds no PHI columns, but a summary free-text field is only as
clean as the person typing — `check-phi-logs.mjs` cannot scan human prose pasted through psql.

## 3. Restore (G-05)

Local rehearsal **PASS** (2026-11-11). Hosted PITR is **unmeasured** — no hosted credentials exist.
When a hosted project exists, rehearse the restore *there* before this section may say more.

## 4. Who to call

Nobody is on call. There is no pager. G-68 (clinical safety officer) is a person who does not exist yet;
G-53's alerting is a procedure without automation. When a real deployment exists, this section gets
names and numbers — writing placeholders would be worse than the empty section.

## 5. What alerts fire automatically

None. Nothing pages, nothing emails, nothing watches. The honest alerting surface today is a person
running the queries in `scripts/access_review.sql` monthly and noticing. Closing G-53 for real needs a
hosted environment with logs to alert on.
