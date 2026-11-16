# G-82 — Contraindication policy: who may override, and what is said

**Status:** BLOCKED — needs clinical sign-off · decision note only, no code · 2026-11-17
**Gap:** G-82 (S1) — "A contraindicated interaction offers the same override picker as a major one."
**Master prompt:** §4 P-13, step 1 only (step 2 — severity-specific refusals — is NOT authorised here).
**Safety doc:** `docs/constitution/05-HEALTHCARE/CLINICAL-SAFETY.md` (WUMI-HC-006).
**Not a medical device claim:** WUMI-HC-006 header says "Wumi is not a certified medical device;
nothing here claims regulatory clearance."

> `[UNVERIFIED]` tags below are load-bearing. D6-41 is an internal **design decision** recorded in
> code comments, not a signed clinical rule, and no clinician has signed any override policy.
> Do not read a `[UNVERIFIED]` line as clinical doctrine, a regulatory requirement, or a severity
> definition. Nothing in this note changes a refusal, a picker, or a row.

## 1. The question

At dispense, a `contraindicated` finding and a `major` finding are both gating findings. The
question is not "which code do we raise" but: **may a prescriber re-authorise a contraindicated
pair and thereby permit dispensing, or must that pair be refused with no override path at all —
and in either case, what is recorded and what is the patient told?**

This note does **not** choose. Choosing is a clinical policy act (CS-04: any change to a safety
check requires a clinician reviewer's sign-off in the PR), and no clinician has signed.

## 2. What exists today (repo facts, not clinical doctrine)

| Fact | Where |
|---|---|
| `drug_interactions.severity` is a CHECK over four tiers: `contraindicated / major / moderate / minor` | `wumi-health/supabase/migrations/20260714000103_rx02_reference_layer.sql` (…0103), `severity` CHECK |
| The dispense gate's gating set is `contraindicated + major`; `major` includes every `unresolved` finding | `…0105_api_dispense_medication.sql`, lines 562-567 |
| **The database already hard-stops contraindicated**: `RAISE EXCEPTION 'contraindicated_blocked'`, commented "non-overridable in v1 … Break-glass is DF-83/Phase 9" | `…0105`, lines 569-575; proven by `supabase/tests/dispense_test.sql` assertion 15 (lines 306-313) |
| `major` requires a non-blank **coded reason keyed to the current finding_id**; stale/fabricated acks are refused; the optional free-text note is encrypted and never load-bearing | `…0105`, lines 577-615; D6-44 |
| `moderate` renders but never gates; `minor` is data-only and never rendered | `medication_safety.dart` lines 25-55; `…0105` header, `dispense_test.sql` line 37-39 |
| The **workstation picker offers all six reasons to both tiers**, including `benefit_outweighs_risk` and `patient_counselled`; the server only checks that a code is non-blank | `wumi-platform/apps/hospital-web/src/app/pharmacy/page.tsx`, lines 30-46 |
| Refusal copy for `contraindicated_blocked` promises an override: "A pharmacist must record a reason to proceed." | `src/lib/errors.ts`, lines 17-18 |
| The API contract says `contraindicated_blocked` → "banner + override path" | `docs/constitution/03-ENGINEERING/API-STANDARDS.md`, line 34 |
| `dispense.refusals` by code is an intended operational signal | `docs/constitution/10-OPERATIONS/OBSERVABILITY.md`, line 51 |
| H-03 control is `contraindicated_blocked` + per-interaction ack; CS-01 requires recorded actor, time and non-empty reason for **any bypass**; CS-03 forbids client-only checks; CS-04 requires clinician sign-off for a change to a check | `CLINICAL-SAFETY.md` §1-2 |
| **There is no clinical safety officer, no incident review board, no hazard review; acceptance condition "a named clinical safety owner and a review cadence exist" is not met** | `CLINICAL-SAFETY.md` §4-5; gap G-68 (gap register line 109) |

**Correction to the gap register's evidence text.** G-82 says "the RPC accepts any non-blank
code." That was true when the note was written (2026-11-12) but is no longer: `…0105` now
hard-stops `contraindicated` and requires a per-finding coded reason for `major`. The live defect
is a **disagreement**: the picker and two pieces of copy offer an override that the RPC refuses.
The orchestrator's replacement row (section 8) should say so.

### [UNVERIFIED] — every clinical assertion in this note

- That `contraindicated` means "life-threatening, or safety not guaranteed even with monitoring"
  and is a "danger limb only" — this appears only in D6-41 code comments (`…0103` lines 129-131;
  `…0105` line 569) and in the gap register's citation of D6-41. `[UNVERIFIED]` — an internal
  design decision, not a signed clinical rule.
- That prescriber re-authorisation makes dispensing a contraindicated pair clinically acceptable.
  `[UNVERIFIED]`
- That a pharmacist may override a `major` finding with a coded reason. The DB permits it; the
  clinical appropriateness is `[UNVERIFIED]`.
- The mapping between the hazard severity "Catastrophic" (H-03) and the interaction tier
  `contraindicated`. `[UNVERIFIED]` — different scales; no mapping exists in the repo.
- Any regulatory requirement to record overrides or to tell the patient anything about them.
  `[UNVERIFIED]` — none is asserted anywhere in the repo, and no number, deadline or instrument
  is named here.
- All patient-facing copy for either option. `[UNVERIFIED]` — no patient-facing interaction copy
  exists in the repo; the existing sentence in `errors.ts` is pharmacist-facing.

## 3. The rule table (proposed — neither column set is signed)

| Severity tier | Who may override | What must be recorded | What the patient is told |
|---|---|---|---|
| `contraindicated` — **option A** (prescriber re-authorisation) | The prescriber, for this pair, this patient and this script. Not the pharmacist, not a nurse, not a super-admin. `[UNVERIFIED]` whether "the prescriber" means the original signer or any prescriber | Prescriber identity, time, bounded reason code from a **closed** set, link to the medication request, and an audit row. The closed set has not been defined — `[UNVERIFIED]`. `benefit_outweighs_risk` must not be assumed into it | `[UNVERIFIED]` — no copy exists. If counselling is required, its wording and who delivers it are `[UNVERIFIED]` |
| `contraindicated` — **option B** (hard stop) | Nobody. No override, no break-glass in v1 | Refusal event only: actor, time, finding/pair, tier, refusal code. `[UNVERIFIED]` whether any instrument requires this; `OBSERVABILITY.md` §51 already counts refusals by code | `[UNVERIFIED]` — no copy exists. Whether the patient must be told the medicine was withheld is `[UNVERIFIED]` |
| `major` | Currently: the dispensing pharmacist with own-password step-up (DB fact, `…0105`). Clinical appropriateness `[UNVERIFIED]` | Coded reason keyed to each current `finding_id`, from the vocabulary in `pharmacy/page.tsx`; optional encrypted free-text note, non-load-bearing (DB fact, D6-44) | `[UNVERIFIED]` — no patient-facing copy exists |
| `moderate` | Nobody needed — renders, never gates, no ack affordance (DB fact, D6-43) | Nothing beyond the finding itself (DB fact) | `[UNVERIFIED]` |
| `minor` | Nobody — data-only, never rendered (DB fact, D6-41) | Nothing (DB fact) | Nothing is surfaced; `[UNVERIFIED]` whether that is acceptable |

## 4. Options, costs, and what breaks

### Option A — prescriber re-authorisation; distinct refusal `contraindicated_blocked`

Contraindicated findings refuse with `contraindicated_blocked` until a bounded, coded
re-authorisation from the prescriber is attached; `major` keeps its coded-reason path and
`unacknowledged_interaction`. This reuses the existing code name but **changes its meaning**.

- **Clinical cost.** `[UNVERIFIED]` whether re-authorisation makes the dispense safe. It converts
  a hard stop into a judgement call, and needs a named clinician to define "prescriber", the
  closed reason set, and the patient notice before any of it can be written. CS-01 then applies in
  full: every bypass needs actor, time and a non-empty reason.
- **Product cost.** A new persisted shape for the re-authorisation (actor, time, reason, script),
  an audit row, new refusal copy in both clients and in `API-STANDARDS.md`, a per-tier reason
  vocabulary in the picker, and a workflow in which pharmacy waits on prescriber availability.
- **What breaks.** The current `…0105` hard stop and assertion 15 in `dispense_test.sql`. The API
  contract silently flips: today `contraindicated_blocked` means "no override", while both
  `errors.ts` and `API-STANDARDS.md` line 34 already describe an override path — those sentences
  would become true for the wrong reason and still need rewriting. H-03's control and CS-04 change
  require clinician sign-off. The `…0105` "DF-83/Phase 9 break-glass" plan collides with a v1
  re-authorisation path and must be reconciled. The picker's `benefit_outweighs_risk` must not leak
  into the bounded set `[UNVERIFIED]`.

### Option B — hard stop `interaction_override_forbidden`; no override at all

Contraindicated findings always refuse with `interaction_override_forbidden`; no reason, no ack,
no break-glass in v1. `major` keeps its coded-reason override.

- **Clinical cost.** `[UNVERIFIED]` whether zero exceptions is right for every contraindicated
  pair. There is no in-product path for a genuine exceptional case; the `…0105` comment already
  anticipates DF-83/Phase 9 break-glass, which this option postpones or discards.
- **Product cost.** **No new server gate is needed** — the behaviour already exists in `…0105`.
  The cost is contract and surface alignment: rename the refusal code, update `errors.ts` and
  `API-STANDARDS.md` line 34, stop the workstation rendering all six reasons for a contraindicated
  finding (`pharmacy/page.tsx` lines 30-46 — this is the actual G-82 defect), and decide the
  patient notice, which does not exist today.
- **What breaks.** Any client that records a reason and retries gets a second refusal. The
  picker's `benefit_outweighs_risk` affordance becomes a lie and must be removed. The existing
  `contraindicated_blocked` sentence and API-contract row become false. Assertion 15 must change
  its expected message. The DF-83 break-glass plan must be explicitly deferred or killed.

**Recommendation: none.** Picking A or B is clinical policy, not an engineering default. The only
non-clinical observation is that B is the smaller change because the DB already implements it —
that is a cost estimate, not a safety recommendation, and it must not be read as one.

## 5. The test that would prove the chosen rule

One new pgTAP file: `wumi-health/supabase/tests/contraindication_policy_test.sql`, `BEGIN` /
`ROLLBACK`, `CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;`, `plan(N)` counted by
grep per the house rule in `dispense_test.sql` line 47. Re-create the fixtures from
`dispense_test.sql` §Fixtures (lines 52-90) **inside this file's own transaction** — do not depend
on the other file's rows: CONTRA patient `…b2` on simvastatin with request `…0005` (clarithromycin
is the one curated `contraindicated` pair), MAJOR patient `…b3` on warfarin with request `…0006`,
pharmacist `…a1` with `p_stepup_password := 'DispenseA9!'`, prescriber `…d1`. All calls below are
to `public.api_dispense_medication` and all refusals are `throws_ok(..., 'P0001', <code>, <label>)`.

**If B is chosen — `contraindication_policy_test.sql`, `plan(9)`:**

1. contraindicated, no ack → `interaction_override_forbidden`;
2. contraindicated + `p_interaction_ack := '[{"finding_id":"<contra id>","coded_reason":"benefit_outweighs_risk"}]'` → `interaction_override_forbidden`;
3. same with `prescriber_reviewed` → `interaction_override_forbidden`;
4. same with `patient_counselled` → `interaction_override_forbidden`;
5. same with `product_confirmed_prescriber` → `interaction_override_forbidden`;
6. contraindicated + a non-blank `p_interaction_override_note` → still `interaction_override_forbidden` (the note is not load-bearing);
7. `SELECT count(*) FROM public.medication_dispenses WHERE medication_request_id = '…0005'` is unchanged after calls 1-6 — no partial write;
8. anti-vacuity: MAJOR `…0006` with a valid coded reason for its current finding_id **succeeds** (`lives_ok`) and writes one dispense row — the gate is not refusing everything;
9. anti-vacuity: a moderate-only script still dispenses (mirrors `dispense_test.sql` assertion 22).

Assertions 2-5 are the proof that the picker's vocabulary cannot cross the tier boundary. They
fail on the current tree only if the code name has not been changed — which is exactly the change
B requires.

**If A is chosen — `contraindication_policy_test.sql`, `plan(10)`:**

1. contraindicated, no re-authorisation → `contraindicated_blocked`;
2. contraindicated + an old-vocabulary reason (`benefit_outweighs_risk`) but **no** prescriber re-authorisation → `contraindicated_blocked`;
3. contraindicated + re-authorisation from the original prescriber with a reason **inside** the closed set → `lives_ok`, one dispense row;
4. contraindicated + re-authorisation from a different/non-prescriber → `contraindicated_blocked` (the identity rule is `[UNVERIFIED]` until signed; assert whichever identity rule the signed note names);
5. contraindicated + re-authorisation with a reason **outside** the closed set → `contraindicated_blocked`;
6. the refusal in 1/2 names the hazard in clinical language (CS-02) — assert the message carries the pair/mechanism, not only the code;
7. the successful dispense in 3 has a recorded actor, time, reason and script link, and an audit row (CS-01 / API-04);
8. a stale re-authorisation for a different `finding_id` is refused (mirrors the H8 stale-ack guard);
9. anti-vacuity: MAJOR `…0006` with a valid coded reason still succeeds;
10. anti-vacuity: a moderate-only script still dispenses.

The **input shape** for the re-authorisation (new RPC parameter or new companion RPC) does not
exist today and is `[UNVERIFIED]`; the signed clinical rule fixes its name, fields and closed
reason set before assertions 3-8 can be written literally.

**Not provable by pgTAP.** "The picker only offers what the RPC accepts" (P-13 acceptance) is a
browser assertion, not a database one — a Playwright test that renders the pharmacy inbox and
asserts the reason options for a contraindicated finding are absent (B) or replaced by the bounded
set (A). That file is step 2, not this note.

## 6. Sign-off — not signed; gap is BLOCKED

| Who | For what |
|---|---|
| **A named clinician — the clinical safety officer (G-68) or a prescriber explicitly authorised by clinical governance** | Signs one option; defines "prescriber", the closed reason set if A, and what the patient is told in either case. CS-04 requires this in the PR that changes the check |
| Founder & CEO / engineering owner | Accepts the product cost and the workflow change after the clinician signs — cannot substitute for the clinical signature |

That role **does not exist yet**: `CLINICAL-SAFETY.md` §4 records no clinical safety officer, no
incident review board and no periodic hazard review (G-68), and §5 condition 3 (a named clinical
safety owner and review cadence) is not met. Therefore this note makes no recommendation, no
severity-specific refusal code has been written in SQL, and the picker has not been changed.
Gap G-82 is `BLOCKED — needs clinical sign-off`.

## 7. The decidable question

> **For a `contraindicated` finding at dispense: may a named prescriber re-authorise that pair for
> that patient and script and thereby permit dispensing (option A, `contraindicated_blocked` with a
> bounded reason set), or must the dispense be refused with no override path in v1 (option B,
> `interaction_override_forbidden`) — and in either case, what exactly is recorded and what exactly
> is the patient told?**

Yes/no on A vs B, plus the closed reason set and the patient sentence. Unsigned. Until a named
clinician signs, the answer is "neither" and no code moves.

## 8. Exact gap row for the orchestrator to write (do not edit here)

Replace the G-82 row in `docs/constitution/13-ROADMAP/ARCHITECTURAL-GAPS.md` with:

```
| G-82 | A contraindicated interaction offers the same override picker as a major one — **BLOCKED — needs clinical sign-off** | S1 — the workstation picker offers all six reasons (incl. `benefit_outweighs_risk`) for both `contraindicated` and `major`, while `…0105` already hard-stops contraindicated with `contraindicated_blocked` and `errors.ts`/`API-STANDARDS.md` both promise an override path. The old "RPC accepts any non-blank code" evidence is stale. Policy note: `docs/clinical/CONTRAINDICATION-POLICY.md` — two options, costs, breaks and the exact pgTAP proofs; clinical assertions tagged `[UNVERIFIED]`; no code changed | name a clinical safety officer (G-68; `CLINICAL-SAFETY.md` §4-5 — none exists), sign one option + the closed reason set + the patient notice, then enforce the severity-specific refusal in `api_dispense_medication` and make the picker offer only what the RPC accepts |
```

`docs/REMAINING.md` lines 85-88 should keep its existing G-82 bullet, with one clause appended:
"→ `clinical/CONTRAINDICATION-POLICY.md`; BLOCKED on a named clinician, no code changed."
