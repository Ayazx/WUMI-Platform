# G-66 — Numeric observation values: encrypt them, or keep them comparable

**Status:** NEEDS DECISION · decision note only, no code · 2026-11-15
**Gap:** G-66 (High) — "Numeric observation values are plaintext. Next step: E-10 decision."
**Master prompt:** §3 decision-blocked · P-14.

## 1. The question, decided

Does `observations.value_quantity` (and the reference band beside it) stay a plaintext
`numeric`, or move into a `*_cipher` column like the 18 narrative columns already do — and if
it moves, which SQL that currently compares, groups and orders by a number is allowed to stop
working in the database?

## 2. What exists today

| Fact | Where |
|---|---|
| `observations.value_quantity numeric`, `value_unit text`, `value_integer integer`, with a `value_type` discriminator (`quantity\|string\|codeable\|boolean\|integer`) | `20260618000033_observation.sql` |
| The reference band is also plaintext: `reference_range_low numeric`, `reference_range_high numeric`, `reference_range_unit text` | `…0080` |
| `interpretation` (`N/L/H/LL/HH/A`) is **computed server-side by comparison** — `p_value_quantity < p_range_low` → `L`, `> p_range_high` → `H` — and recomputed on amend | `…0082:244-255`, `…0093` |
| 15 migrations reference `value_quantity`; the readers include trends (`GROUP BY code_code, value_unit`, `HAVING count(*) >= 2`, `DISTINCT ON … ORDER BY effective_time DESC`, `min/avg/max`), the clinician summary, the lab draft read, and the ordering-provider value read | `…0052`, `…0059`, `…0090`, `…0140`, `…0141` |
| The crypto substrate is **text-only**: `authz.encrypt_phi(p_plain text)`, `authz.encrypt_phi_bound(p_plain text, p_context)`, and the row binder `authz.bind_row_cipher` tags `bytea` columns with `wumi1.<tag>.` | `…0017`, `…0135`, `…0137` |
| None of the 18 bound `*_cipher` columns is numeric — the binder's tag is a text prefix inside the envelope, so a `numeric` column cannot carry it at all | `…0137` |
| A dump taken **without** Vault is genuinely undecryptable — measured in the restore rehearsal, which found vault secrets are not in the dump | G-05 evidence, `scripts/rehearse_restore.sh` |
| `patients.given_name`, `family_name`, `birth_date`, `app_id`, `card_token` are **plaintext** | `…0020` |

That last row is the fact that decides this note, and it is worth stating before the options:
encrypting the number while the name stays plaintext means a dump without Vault still says
*"Ayesha K., born 1988, glucose 7.4"* — the number is the one part of that sentence the
attacker could not read.

## 3. Options

| | What it is | Cost | What it breaks | What it makes impossible |
|---|---|---|---|---|
| **A** | Keep plaintext; write the residual risk down and name what protects it | 0 days | Nothing: interpretation, ranges, trends and aggregates all stay in SQL | Any claim that clinical *values* are encrypted at rest |
| **B** | `value_quantity` → `value_quantity_cipher bytea` (and the same for the reference band), decrypted inside the read RPCs | 15 migrations' worth of call sites (9 RPCs): a cast on every write and read; `GROUP BY` / `HAVING` / `ORDER BY` / `avg` / `min` / `max` move out of SQL or run over a decrypted CTE; decrypt cost per row **not measured** `[UNVERIFIED]`; storage grows by the pgp envelope per row (must be measured, not assumed) | Every range query (`WHERE value_quantity > x`) and every index on the value; population-level SQL analytics, which G-47's dataset builder would have to decrypt row by row. Clinical flagging survives — `interpretation` is already computed at write time from the plaintext the caller holds | Cheap aggregate queries over values; a `numeric` column at all |
| **C** | Keep the plaintext number **and** store an encrypted copy beside it | Cheap to write | Nothing — and it protects nothing: the plaintext copy is the one an attacker reads | Nothing. This is theatre and is listed only to be rejected |
| **D** | Order-preserving or homomorphic encryption so comparisons stay in SQL | No construction has been selected, measured or reviewed `[UNVERIFIED]` | Nothing known | Unencrypted-value leakage: OPE leaks order, and for a value distribution order is most of the information |

## 4. Recommendation

**A — keep the value plaintext — and record the risk instead of pretending it is closed.**

Reason: the value's protection today is RLS, the Vault boundary, and a backup that cannot be
decrypted without Vault. Encrypting the number removes SQL's ability to compare, group and
aggregate it — which is what a lab result *is* — and buys a partial gain only, because
`patients.given_name`/`family_name`/`birth_date` remain plaintext, `code_code` and
`effective_time` remain plaintext, and `patient_id` remains plaintext. If at-rest exposure is
the real concern, the ordering of the work is: **`patients` demographics first, narratives
second (already done), numbers third.** Doing the third first is the least protection for the
most breakage.

What would change the recommendation:

- A signed requirement that clinical values be encrypted at rest → B, and the same package
  must measure the decrypt cost before it is enabled, not after.
- G-40 (per-tenant key separation) landing → the number is then the cheapest column to add to
  an envelope that already exists for another reason.
- The requirement arriving with a **named analyte scope** (encrypt only a listed set of
  sensitive codes, via a policy table) → a partial B that keeps vitals comparable. This is the
  only version of B that a lab can live with, and it is a policy table, not a blanket.
- A measured incident where a dump leaked without Vault → A is no longer defensible.

## 5. The test that would prove it

Chosen option A. The test is a set of invariants that (i) prove the decision holds and (ii)
fail loudly if someone half-migrates a value column later.

`wumi-health/supabase/tests/observation_value_encryption_test.sql` — pgTAP, `plan(5)`:

1. `is((select count(*) from information_schema.columns where table_schema = 'public' and
   table_name = 'observations' and column_name like 'value\_%cipher'), 0)` — no numeric value
   is half-encrypted. This is the gate that makes a partial migration impossible.
2. `is((select count(*) from information_schema.columns where table_schema = 'public' and
   table_name = 'observations' and column_name in ('value_quantity','reference_range_low',
   'reference_range_high') and data_type = 'numeric'), 3)` — the three comparable columns are
   still numeric, so the decision is a fact in the catalog and not only in this note.
3. A quantity below the band still stores `interpretation = 'L'` through
   `api_upsert_result_observation` — the server-side comparison survives.
4. Two readings in `mg/dL` and one in `mmol/L` produce **two** metrics, not one — the existing
   unit guard in `trends_projection_test.sql` still passes, so a future encryption attempt
   cannot quietly mix units.
5. A clinician read returns the numeric value unchanged (`api_get_clinician_summary` carries
   `value_quantity = 7.4` for the seeded row) — the read path is untouched.

If B is chosen instead, assertions 1–3 are replaced by: the write stores ciphertext
(`value_quantity IS NULL`), `authz.decrypt_phi` returns the original numeric, the binder
refuses a ciphertext copied from another observation (`ciphertext_context_mismatch`), and a
measured decrypt timing for one patient's series is recorded in the migration header.

## 6. Sign-off

| Who | For what |
|---|---|
| **Founder & CEO / engineering owner** | Accepts the residual risk in writing — option A is an accepted risk, not a fix |
| **Data Protection Lead** | Confirms A is defensible given that demographics are plaintext, or orders the order of work reversed |
| **Clinical governance (a named clinician)** | Only if B is chosen: no clinical behaviour may change, and the interpretation must still be computed server-side |

`[UNVERIFIED]`: the per-row decrypt cost and the storage delta of option B on this schema —
neither has been measured, and no number is offered here. `[PENDING LEGAL]`: whether any
instrument requires clinical values to be encrypted at rest (as opposed to access-controlled),
which is the only thing that would make A wrong on compliance grounds rather than on
engineering grounds.

**The line to sign:** *"Numeric observation values stay plaintext, and if at-rest exposure is
the concern the order of work is `patients` demographics first and numbers third — yes / no."*
