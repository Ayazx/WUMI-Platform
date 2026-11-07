# Incident Response

Doc ID: WUMI-SEC-008 · v1.0 · Status: runbook in force; legal notification
steps `[PENDING LEGAL]`.

## 1. Severity

| Sev | Definition | Examples | Response |
|---|---|---|---|
| **S1** | Patient harm possible, or PHI exposed, or money ledger corrupt, or total outage | wrong-patient record shown; service-role key leaked; `rails_entries` mismatch; DB down | stop the affected writes immediately, notify founder within 1 hour, written postmortem within 72 h |
| **S2** | One role or one facility cannot complete a core workflow | dispense blocked for all pharmacists; login failing for a facility | workaround at the desk within the hour, fix within the week |
| **S3** | Degraded performance, cosmetic, single-user issue | slow queue board; a button misaligned | normal backlog |

Detection today is manual (a user calls). That is the gap this document cannot
paper over — see `10-OPERATIONS/OBSERVABILITY.md` §3.

## 2. Runbook — PHI exposure suspected

1. **Contain.** If the exposure is a live session or a key, revoke it:
   `authz.bump_perm_version_for_user` / set `user_coarse_roles.status`,
   rotate the key (`ENCRYPTION.md` E-08 has no procedure yet — this is why E-08
   is listed as a weakness, not a task).
2. **Preserve.** Do not delete logs or rows. Export `authz.audit_log` and
   `authz.security_events` for the window, plus Postgres logs.
3. **Scope.** Query `audit_log` by `actor_uid`, `table_name`, `row_pk`, and time
   window. Determine: which patients, which fields, which actor, how many rows.
4. **Assess.** Was C4 narrative exposed, or C2 demographics only? The answer
   changes the notification obligation.
5. **Notify.** Founder decides, with legal input. Recipients and deadlines are
   `[PENDING LEGAL]` — see `PRIVACY.md` §3. Never guess a deadline publicly.
6. **Fix.** Ship the control that would have prevented it, with a test that
   fails without it.
7. **Postmortem.** Facts, timeline, user-visible impact, detection gap, fix,
   prevention test. No blame; "human error" is not a root cause.

## 3. Runbook — money ledger mismatch

1. Freeze writes: stop payment recording for the affected facility (no UI switch
   exists yet — G-52).
2. Reconcile: sum `payments` per invoice vs `invoices.paid_total` vs
   `rails_entries`. A non-zero difference is the incident.
3. Identify the first divergent payment by `created_at`.
4. Correct with **new rows** (a reversal entry), never an UPDATE (DB-05).
5. Add a pgTAP assertion reproducing the divergence.

## 4. Runbook — wrong patient association

This is the highest-harm case in healthcare software.

1. Stop the session that produced it; preserve the encounter row.
2. Determine whether the error is display-only or persisted (a note written to
   the wrong chart is persisted harm).
3. If persisted: do not delete. Add an addendum on the wrong chart stating the
   error, and re-create the content on the correct chart with an audit trail.
4. Notify the treating clinician and the founder.
5. Root cause: which identity path failed — CNIC lookup, card token, a list
   selection, a stale screen? Add a test at that path.

## 5. Communication rules

- One named incident owner, one channel, one status update cadence.
- Say what is known, what is not known, and when the next update comes.
- Never state a cause before the evidence supports it; never state a
  compliance position at all (none is certified).

## 6. Postmortem template

```
Incident: <one line>
Severity: S1/S2/S3   Owner:   Detected by:   Detected at:
Impact: <patients, facilities, data classes, duration>
Timeline: <UTC, factual>
Root cause: <mechanism, not a person>
Detection gap: <why it was not caught earlier>
Fix: <commit, migration, test>
Prevention: <the test that now fails without the fix>
Open risks: <what remains>
```

## 7. Gaps

| ID | Gap |
|---|---|
| G-52 | No kill switch to freeze writes for one facility during an incident |
| G-53 | No on-call rotation or alerting (no alerts exist) |
| G-54 | No incident log store — incidents would live in chat |
| E-08 | No key rotation procedure, which containment step 1 needs |
| — | Breach-notification obligations `[PENDING LEGAL]` |
