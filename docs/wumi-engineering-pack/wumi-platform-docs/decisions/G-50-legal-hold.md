# G-50 — Legal hold: one flag that must stop every destructive job

**Status:** NEEDS DECISION · decision note only, no code · 2026-11-15
**Gap:** G-50 (High) — "No legal-hold mechanism. Next step: hold flag honoured by the
retention job."
**Master prompt:** §3 decision-blocked · P-14.

## 1. The question, decided

Decide: **(a)** what a hold attaches to (one patient, a facility, a matter), **(b)** who may
place and release one and what they must record, **(c)** whether a hold blocks only deletion
and anonymisation or also *writes* (a litigation freeze on alteration), and **(d)** what
happens to a hold when two records are merged. Then the mechanism is one table and one
helper function.

## 2. What exists today

**No hold exists in any form.** No `legal_hold` column, table, helper or permission appears in
any of the 150 migrations.

What does exist is the exact shape a hold should copy, twice:

| Precedent | Where | What it proves |
|---|---|---|
| `public.vault_items` + `authz.is_vault_blocked(resource_type, resource_id, patient_id)` — **one** shared deny helper, ANDed into seven SELECT policies | `20260705000055_vault_boundary.sql` | a per-patient deny that holds even for the owner, appended everywhere by one function |
| `public.break_glass_grants` — patient-keyed, scoped, expiring, reason-bearing | `20260618000024_consent_tables.sql:118` | a per-patient instrument with a reason and an expiry, already audited |
| `patients.merged_into` + `public.patient_root(uuid)` | `20261113000146_patient_merge.sql` | a patient may have a merged family; a hold that ignores it silently stops applying after a merge |
| `authz.audit_log` is append-only and unreadable by every app role | `20260618000018_audit_log.sql` | the log cannot double as the hold register |

Three facts make the ordering awkward and must be stated rather than hidden:

1. **There is nothing to honour yet.** G-42 (retention) has no job, and G-44
   (deletion/anonymisation) has no workflow. A hold today would be enforced by no code path.
   It becomes meaningful the moment G-42's apply step or G-44's anonymise RPC exists.
2. **Not every delete goes through an RPC.** `public.observations` still carries a `FOR DELETE`
   policy and `GRANT … DELETE` from `…0033`, so a clinician can hard-delete an observation
   through PostgREST. A helper called only by RPCs does not see that path.
3. **A hold has no natural expiry.** `break_glass_grants` expires by design; a hold ends when
   a human says so, which means release needs its own reason and actor or the hold becomes
   permanent by neglect.

## 3. Options

| | What it is | Cost | What it breaks | What it makes impossible |
|---|---|---|---|---|
| **A** | `patients.on_legal_hold boolean` | 1 column, minutes | No reason, no authority, no scope, no release record — the shape ADR-0012 rejected for merge | Answering "who ordered this, under what authority, and when was it lifted" |
| **B** | `legal_holds(id, patient_id, scope, matter_reference, reason, placed_by, placed_at, released_by, released_at, release_reason)` + `authz.patient_on_legal_hold(uuid)` resolving through `patient_root`, + `BEFORE DELETE` trigger on `patients`, + `legal.hold` permission | 1 migration, 1 table, 1 helper, 1 trigger, 1 permission, 1 pgTAP file · ~2–3 days · storage negligible | Nothing today. Later, a held patient cannot be anonymised or purged — which is the point | A hold with no stated authority — deliberate |
| **C** | Facility-wide flag on `facilities` | Cheaper to place | It freezes a whole clinic's retention: every other patient's data becomes immortal too | Per-patient precision; a clinic cannot answer one subpoena without keeping everything |
| **D** | A register in a document, honoured by humans | 0 days | Nothing enforces it. The first destructive job written by someone who never read the document silently violates the hold | Any evidence that the hold was honoured |

## 4. Recommendation

**B, shipped in the same package as G-42's dry run**, so the helper has a real caller and a
real test from its first day rather than existing as a flag nobody reads.

Reason: the helper is the whole value. `authz.patient_on_legal_hold(uuid)` is the single
predicate that G-42's apply step and G-44's anonymise RPC both call, which is precisely the
`is_vault_blocked` pattern this codebase already trusts — one deny, appended everywhere, no
second copy of the rule to drift. Resolving through `patient_root()` is not optional: without
it, merging a duplicate silently lifts the hold on the survivor's family.

Also stated, because it is a limit of B rather than a feature: the `BEFORE DELETE` trigger
guards `patients` only. A clinician's direct `DELETE` on `observations` (permitted today) is
**not** blocked by a hold. The honest fix is routing clinical deletes through an RPC — a
separate package — and until then the hold covers what the platform's own jobs do, not what a
determined clinician can do by hand.

What would change the recommendation:

- Legal saying a hold must also freeze **writes** (no alteration during litigation) → B gains
  a write-freeze branch and must compose with G-52's per-facility freeze, or the two flags
  will contradict each other. That is a second note.
- Legal saying a hold attaches to a **matter** spanning several patients → the table gains a
  `matter_id` and the helper resolves matter → patients; the rest of B is unchanged.
- A facility-level hold being a real requirement (a whole clinic under investigation) → C is
  added *as a second scope* on B's table, not as a replacement.

## 5. The test that would prove it

`wumi-health/supabase/tests/legal_hold_test.sql` — pgTAP, `plan(8)`:

1. `api_place_legal_hold(<patient>, <reason>, <matter_reference>)` writes one row and one
   `authz.audit_log` row naming the actor; `authz.patient_on_legal_hold(<patient>)` is true.
2. A blank `matter_reference` raises `matter_reference_required` — a hold without an authority
   cannot be placed.
3. A second active hold on the same patient raises `legal_hold_exists`.
4. `authz.patient_on_legal_hold(<merged duplicate id>)` is true when the hold is on the
   survivor, **and** the reverse — the helper resolves through `patient_root()`.
5. `DELETE FROM public.patients WHERE id = <held>` raises `patient_on_legal_hold`.
6. `api_release_legal_hold(<hold>, <reason>)` records actor and timestamp and the helper then
   returns false; releasing twice raises `legal_hold_not_active`.
7. A user without `legal.hold` is refused (`not_authorized`) on both place and release.
8. The G-42 dry run excludes a held patient — asserted in `retention_policy_test.sql` and
   referenced here so the two files cannot drift apart.

## 6. Sign-off

| Who | For what |
|---|---|
| **Legal counsel** | The instrument itself: what a valid hold is, what a valid matter reference looks like, who may place one — `[PENDING LEGAL]` |
| **Founder & CEO** | Countersigns; owns the operational cost of a clinic whose records cannot be touched |
| **Data Protection Lead** | How a hold interacts with an erasure request (G-44) — a hold must win, and that must be written down, not inferred |

`[UNVERIFIED]`: whether a hold must also preserve the *absence* of change (a write freeze), and
whether a subpoena or court order in this jurisdiction is served on the facility or on the
platform. `[PENDING LEGAL]`: the retention of the hold record itself — a released hold is
evidence, and nothing in this note says how long it is kept.

**The line to sign:** *"A hold is a patient-keyed row with an authority reference, a reason, an
actor and a release record, enforced through one shared helper that every destructive job must
call, and it blocks deletion and anonymisation but not writes — yes / no."*
