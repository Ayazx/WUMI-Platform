# Incident procedure — G-54

**Status:** written 2026-11-15 · P-07

## What counts as an incident

| Severity | Meaning | Example shape |
|---|---|---|
| `sev1` | Clinical data at risk or crossed between patients | A merge pointed at the wrong survivor; PHI rendered on another patient's screen |
| `sev2` | A capability is wrong for real work | Charges double-recording; a refusal screen blocking a whole role |
| `sev3` | Cosmetic or single-user | A badge showing stale text; a sorting bug in one list |

## The procedure, in four lines

1. **Stop the bleeding** — `api_set_facility_freeze(org, true, reason)` if writes make it worse
   (`docs/operations/RUNBOOK.md` §1). Reads stay up.
2. **Record it** — `api_log_incident(org, severity, title)`. The row is the memory; the chat message is not.
3. **Acknowledge** — `api_acknowledge_incident(id)` by the person who picks it up, so the next reader
   knows a human has seen it.
4. **Resolve with the truth** — `api_resolve_incident(id, summary)`. The summary is the retrospective
   record; write what happened, not what should have.

All four transitions are audited (`authz.audit_log`, table `incidents`). The pgTAP suite asserts the
lifecycle end to end (`supabase/tests/incident_log_test.sql`).

## Rules

- **No PHI in incidents.** Not in the title, not in the summary. Chart/app id in the ticket system;
  the incident row keeps none. The schema cannot enforce this for free text — it is a rule for people,
  and the doc is where it lives.
- **Every sev1 gets a freeze decision** — even if the decision is "no freeze", record why in the summary.
- **The record is not the retrospective.** This table answers "what happened and when"; a sev1 also
  needs the five-why written somewhere a future operator will find it (this directory).

## What does not exist

No paging, no auto-escalation, no sev1 timer, no on-call rotation (G-53, G-68 — both walls until there
is a hosted deployment and a named person). Nothing here pretends otherwise.
