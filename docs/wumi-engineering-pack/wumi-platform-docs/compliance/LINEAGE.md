# Lineage — where a row came from

**Status:** written 2026-11-15 · P-12 · gap G-49

## The question this answers

A reviewer looking at a haemoglobin value of 11.2 asks three things: which order asked for it, which
visit that order belonged to, and whose chart it is. Without that, a number in a chart is unattributed
and a dispute has nothing to stand on.

```sql
select public.api_get_lineage('observations', '<observation id>');
```

Returns:

```json
{
  "target":  { "table": "observations", "id": "…" },
  "patient": "…",
  "chain": [
    { "table": "observations",       "id": "…" },
    { "table": "diagnostic_reports", "id": "…" },
    { "table": "service_requests",   "id": "…" },
    { "table": "encounters",         "id": "…" }
  ]
}
```

## What is covered, and what is not

Covered — the four tables that have a **real foreign-key chain** to walk:

| Target table | Walk |
|---|---|
| `observations` | observation → report → order → encounter |
| `diagnostic_reports` | report → order → encounter |
| `service_requests` | order → encounter |
| `medication_requests` | request → encounter |

Not covered, deliberately:

- **Anything reached by convention rather than by FK.** A table with a soft link has no lineage to
  report, and inventing one would be worse than saying "not defined".
- **The chain stops at the encounter.** It does not attempt to reconstruct which clinician was at the
  keyboard; that is the audit log's job (`authz.audit_log`), and the two are different questions.
- **Merged patients.** The chain resolves to the patient id the row carries. `patient_root()` is what
  maps that to the surviving record; lineage does not silently follow the merge.

## Refusals

| Code | When |
|---|---|
| `not_authenticated` | no session |
| `lineage_table_unknown` | a table name outside the four — an input error, not an empty answer |
| `row_not_found` | the row does not exist |
| `not_authorized` | the caller has no access to that patient's chart |

An empty chain is never returned for an unknown table: an empty answer would read as "this row has no
origin", which is a claim, and a false one.

## Honest limits

- A directly-entered observation (no report, no order) returns a **shorter chain** — the absent links
  are absent, not filled with guesses.
- The walk is one level per FK. A future table that copies data instead of referencing it breaks the
  chain, and `lineage_test.sql` would not catch that; the FK is the contract.
- No UI reads this yet. It is an RPC with a pgTAP suite (`supabase/tests/lineage_test.sql`), not a screen.
