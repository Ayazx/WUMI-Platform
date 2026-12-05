# G-47 — De-identification: what a research dataset is allowed to contain

**Status:** NEEDS DECISION · decision note only, no code · 2026-11-15
**Gap:** G-47 (High) — "No de-identification → research blocked. Next step: de-identification
pipeline." (Same blocker as G-74.)
**Master prompt:** §3 decision-blocked · P-14.

## 1. The question, decided

For a research dataset released from this database, decide: **(a)** is the artefact a live
view or a frozen, versioned snapshot, **(b)** which fields may appear at all, **(c)** is the
patient pseudonym stable across datasets or salted per dataset, and **(d)** who signs a
release and what they check before it leaves. Then the pipeline is a mapping of those four
answers, not a design.

## 2. What exists today

**Nothing research-shaped exists.** No `research` schema, table, view, function or dataset
register appears in any of the 150 migrations. G-74 records the same absence for the AI path.

What the schema *already* offers a dataset — this is the part that is cheap:

| Field | Where | Why it matters for research |
|---|---|---|
| `observations.value_type`, `value_quantity`, `value_unit`, `value_integer`, `value_string`, `value_codeable_system/code` | `…0033` | typed analytics without parsing free text |
| `observations.code_system`, `code_code`, `code_display`, `effective_time` | `…0033` | a coded, time-stamped fact |
| `observations.interpretation`, `reference_range_low/high/unit`, `interpretation_overridden` | `…0080` | the abnormal/normal label is already computed server-side |
| `patients.gender`, `patients.birth_date` | `…0020` | the two demographic axes a dataset needs — and the two that must be generalised |

What it must never carry, and where it lives:

| Risk | Where it is |
|---|---|
| Direct identifiers in plaintext: `given_name`, `family_name`, `birth_date`, `app_id`, `card_token` | `patients` (`…0020`) |
| Identifiers, display ciphertext and a deterministic CNIC blind index | `patient_identifiers.value_cipher`, `.value_bidx` (`…0021`) |
| Free-text narratives across **18** `*_cipher` columns (`encounters.note_cipher`, `reason_narrative_cipher`, `assessment_cipher`, `observations.note_cipher`, `diagnostic_reports.conclusion_cipher`, `specimen_note_cipher`, …) | `…0033`, `…0060`, `…0080` |
| PDF bytes | the private `reports` bucket at `<patient_id>/…` (`…0053`) — unreachable from SQL |
| Full-row copies of everything above, on every write | `authz.audit_log.old_data` / `new_data` (`…0018`) |
| Actor identity per derived row | `provenance.agent_user_id`, `.agent_practitioner_id` (`…0036`) |

Two existing decisions constrain the answer:

1. **The house pattern for a deterministic pseudonym already exists** —
   `authz.cnic_blind_index` and `authz.claim_code_hash` are keyed HMACs over *separate* Vault
   secrets (`…0017`), and the header explains why the two must never share a key. A patient
   pseudonym needs its own secret for the same reason.
2. **Merged patients exist.** `patients.merged_into` plus `public.patient_root(uuid)`
   (`…0146`) mean a naive `GROUP BY patient_id` **double-counts** one person as two. ADR-0012
   names this consequence explicitly.

There is also no place to record a research opt-out: `consents.category` is constrained to
`('labs', 'prescriptions', 'encounters', 'imaging')` (`…0024:55`), and the per-patient consent
posture defaults to `'private'` (`…0065`). Neither expresses "may be used for research".

## 3. Options

| | What it is | Cost | What it breaks | What it makes impossible |
|---|---|---|---|---|
| **A** | A read-only view (`research_observations`) over live data with a pseudonym expression | 1 view · ~1 day · zero storage | Nothing | A frozen dataset: the numbers change under a reviewer's feet, and there is nothing for lineage (G-49) to point at |
| **B** | A materialised, versioned dataset: `research_datasets(id, version, created_by, created_at, method, row_count, approved_by)` + `research_observations(dataset_id, pseudonym, age_band, sex, code_code, value_quantity, value_unit, effective_time, interpretation)` | 1 migration, 2 tables, 1 RPC, a refresh job · ~4–6 days · storage = one row per observation per dataset · refresh is a full scan of `observations` | Nothing in the product — no screen reads it | Nothing technically. But the pseudonym is one-way, so a wrong dataset can only be replaced, never repaired |
| **C** | B plus a generalisation/suppression gate (age bands, dates shifted to month, small-cell suppression) | +2–3 days and a threshold a reviewer must sign | Rare diagnoses get suppressed; a partner may call the dataset useless | Fine-grained subgroup research |
| **D** | A CSV export script, no table | ~1 day | Nothing | Re-issuing a corrected dataset; any lineage claim; any answer to "which version did this figure come from" |

## 4. Recommendation

**B, with the generalisation columns (`age_band`, `effective_time` truncated to month) present
from the first migration, and C's suppression threshold deferred until a reviewer signs one.**

Reason: research value comes from a *stable artefact*. A view cannot be reviewed, versioned or
cited, and G-49's lineage has nothing to attach to. Duplication is the cheapest cost in this
whole note. Generalising dates and ages from day one costs nothing extra now and is the one
change that is expensive to retrofit, because every published figure would shift.

Two sub-decisions that belong inside B and are stated here so they are not decided by an
implementer:

- **The pseudonym is salted per dataset.** The same patient in two datasets gets two
  pseudonyms, so datasets cannot be joined back together by a recipient. The salt is stored
  with the dataset row; the mapping patient→pseudonym is not stored at all.
- **Rows resolve through `patient_root()`** before pseudonymisation, or a merged duplicate is
  counted twice — ADR-0012's named consequence.

What would change the recommendation:

- A partner who only wants aggregate counts → A and B collapse into a much smaller summary
  table, and the per-row artefact is unnecessary.
- Legal requiring a formal re-identification-risk assessment before *any* release → C becomes
  mandatory before the first dataset, not after.
- A research opt-out becoming a consent category → the exclusion predicate is a join to
  `consents`, and B's refresh must carry it or the first dataset is unlawful by construction.

## 5. The test that would prove it

`wumi-health/supabase/tests/research_deidentification_test.sql` — pgTAP, `plan(7)`:

1. Materialising the seeded patient produces a row whose serialised text contains **no**
   `app_id`, **no** `card_token`, no name and no CNIC digits — `ok(position(<each> in
   row::text) = 0)`, one assertion over the concatenated row.
2. The pseudonym differs from `patient_id` and from `encode(authz.cnic_blind_index(<seeded
   cnic>), 'hex')` — `isnt`.
3. Two observations of one patient in one dataset share a pseudonym (`is`); the same patient
   in two datasets gets two different pseudonyms (`isnt`).
4. `hasnt_column('public', 'research_observations', 'note_cipher')` and the same for
   `conclusion_cipher` — free text cannot be carried by accident.
5. A merged duplicate's observations appear **once**, resolved through `patient_root()`
   (`is(count, 1)`).
6. A patient who has opted out (a `consents` row or a dedicated flag — decided above) is
   absent from the dataset (`is(count, 0)`).
7. Re-running the same dataset `version` is idempotent (`is(count, <before>)`).

## 6. Sign-off

| Who | For what |
|---|---|
| **Data Protection Lead / legal counsel** | Which fields may leave, whether an opt-out is required, and what the release agreement must say — `[PENDING LEGAL]` |
| **A named clinical or research reviewer** | The suppression threshold (C) and whether the dataset answers a real question — `[UNVERIFIED]` who this person is |
| **Founder & CEO** | Countersigns the release; owns the partner relationship |

`[UNVERIFIED]`: which de-identification standard (if any) applies, and therefore which field
list is sufficient. **Do not import a field list from a foreign statute** — the enumerated
identifier list must come from the signatory. `[PENDING LEGAL]`: whether patient consent is
required for secondary use, and whether the platform or the facility may release a dataset.

**The line to sign:** *"A research dataset is a frozen, versioned snapshot with a per-dataset
pseudonym, generalised age and month-level dates, and no free text — and I name the fields it
may contain — yes / no."*
