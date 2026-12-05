# AI Scribe readiness — the contracts that are missing

**Status:** document-only. No integration, gateway, adapter, prompt, dataset, provider key or UI was
created by this file. **No PHI-provider exists, so no integration is to be built.**
**Evidence date:** 2026-11-17 — the authoritative gap status is
[`ARCHITECTURAL-GAPS.md` §14](../constitution/13-ROADMAP/ARCHITECTURAL-GAPS.md), and the short wall
list is [`REMAINING.md`](../REMAINING.md).

**Legend**

- `BLOCKED` — repository evidence names the item as absent, or a human/legal decision is required.
- `[UNVERIFIED]` — no evidence in the reviewed sources either way; must be checked against a live
  system, a signed document or a named person before it may be relied on.

## Source map — the constitution docs this file only restates

| Document | What it governs |
|---|---|
| [AI-CONSTITUTION.md](../constitution/06-ARTIFICIAL-INTELLIGENCE/AI-CONSTITUTION.md) | A-01…A-07; "AI drafts. A named clinician signs."; draft→edited→approved→signed |
| [AI-SCRIBE.md](../constitution/06-ARTIFICIAL-INTELLIGENCE/AI-SCRIBE.md) | SC-01…SC-10; pipeline; four named blockers; forbidden claims |
| [AI-GATEWAY.md](../constitution/06-ARTIFICIAL-INTELLIGENCE/AI-GATEWAY.md) | the only entry point; 11-step pipeline; task registry; AG-01/AG-02; §5 blockers |
| [MODEL-GOVERNANCE.md](../constitution/06-ARTIFICIAL-INTELLIGENCE/MODEL-GOVERNANCE.md) | registry fields, MG-01…MG-07, roles, §5 current state |
| [EVALUATION-FRAMEWORK.md](../constitution/06-ARTIFICIAL-INTELLIGENCE/EVALUATION-FRAMEWORK.md) | dataset rules, metrics, hallucination sets, threshold policy, §7 what is missing |
| [AI-SECURITY.md](../constitution/06-ARTIFICIAL-INTELLIGENCE/AI-SECURITY.md) | AIS-01…AIS-08; AIS-04 identifier scan; AIS-06 egress allow-list |
| [CLINICAL-AI.md](../constitution/06-ARTIFICIAL-INTELLIGENCE/CLINICAL-AI.md) | CA-01…CA-06; five categories; §5 regulatory position; §6 blockers |
| [PROCESSORS.md](../compliance/PROCESSORS.md) | the processor register — row required before a provider enters a code path |
| [ARCHITECTURAL-GAPS.md](../constitution/13-ROADMAP/ARCHITECTURAL-GAPS.md) | G-69…G-74, §14 authoritative status |

## Verified current state

All five are statements in the repository, not inferences:

- No AI gateway exists ([AI-GATEWAY.md](../constitution/06-ARTIFICIAL-INTELLIGENCE/AI-GATEWAY.md) header:
  "**No gateway exists.**"; G-69).
- No PHI-permitted provider and no AI processor row — "No AI provider row because none is
  contracted (G-69…G-74)" ([PROCESSORS.md](../compliance/PROCESSORS.md) §4); "Providers with PHI
  terms: none verified" ([MODEL-GOVERNANCE.md](../constitution/06-ARTIFICIAL-INTELLIGENCE/MODEL-GOVERNANCE.md)
  §5); G-70.
- No dataset, answer keys, named reviewer, harness or baseline — all five are "none" in
  [EVALUATION-FRAMEWORK.md](../constitution/06-ARTIFICIAL-INTELLIGENCE/EVALUATION-FRAMEWORK.md) §7;
  "No thresholds are set yet" in
  [AI-SCRIBE.md](../constitution/06-ARTIFICIAL-INTELLIGENCE/AI-SCRIBE.md) §4; G-71.
- No prompt registry — §5 blocker in
  [AI-GATEWAY.md](../constitution/06-ARTIFICIAL-INTELLIGENCE/AI-GATEWAY.md); G-69.
- No draft/signed UI distinction for generated text — G-72, severity S1, "blocks any clinical AI".

Gap rows touched: **G-69, G-70, G-71, G-72, G-73, G-74**; related human walls **G-68** (no clinical
safety officer) and **G-63** (no named terminology reviewer).

---

## C1 — Provider terms (signed, PHI-permitted)

**Status: BLOCKED.** No provider is contracted; no integration may be built.

The contract must state, and the repository must be able to show:

1. Provider legal identity, ASR/model id and a **pinned version/date** — MG-02, "latest" is not a
   version ([MODEL-GOVERNANCE.md](../constitution/06-ARTIFICIAL-INTELLIGENCE/MODEL-GOVERNANCE.md) §2).
2. A **signed DPA** read by a named human: `contract_status = signed_dpa` and a deliberate
   `verified_at`, not an inferred value ([PROCESSORS.md](../compliance/PROCESSORS.md) §3 and §5).
   A-07 and AG-02 disable a provider without signed terms by configuration, not by hope.
3. An explicit **PHI-permitted / not-permitted flag with the contract reference** — the registry
   field in MODEL-GOVERNANCE §2; the gateway's per-provider PHI policy flag in
   [AI-CONSTITUTION.md](../constitution/06-ARTIFICIAL-INTELLIGENCE/AI-CONSTITUTION.md) §Security.
   SC-10 additionally requires patient consent to the processing location before audio leaves the
   facility.
4. **Region and data-retention terms**, plus sub-processors — MODEL-GOVERNANCE §2 cites
   `PRIVACY.md` §3. A Pakistan-market in-country requirement is `[PENDING LEGAL]` in PROCESSORS §2.
5. **Urdu / English / code-switch ASR quality evidence** — named as a start blocker in
   AI-SCRIBE §5. None is present in the reviewed sources: `[UNVERIFIED]` whether any vendor has
   supplied it.
6. **Egress host allow-list** (AIS-06), **cost per 1k input/output tokens** and **latency p50/p95 on
   Wumi tasks** (MODEL-GOVERNANCE §2). Cost/latency figures are `[UNVERIFIED]` — no provider, no
   measurement, no cost budget (G-73).
7. Fallback rule: only to providers permitted for the task's PHI class (AG-01). A non-permitted
   fallback is a breach, not a degraded mode.
8. Processor row added **before** the integration ships (PROCESSORS §5 rules), founder approval and
   an ADR for a new provider or jurisdiction (MG-03).

**Unblock proof:** signed document in the named human's hands; `api_list_processors()` returns the
AI row with `signed_dpa` and a human-set `verified_at`; the model registry row carries the PHI flag
and contract reference; an ADR records the jurisdiction. Until then: no SDK, no key, no audio, no
record text, no adapter.

**Gap rows:** G-70 (primary), G-69, G-73; G-68 for the clinical owner, not the contract.

## C2 — Evaluation dataset and thresholds

**Status: BLOCKED.** Everything in §7 of
[EVALUATION-FRAMEWORK.md](../constitution/06-ARTIFICIAL-INTELLIGENCE/EVALUATION-FRAMEWORK.md) is
"none"; G-71.

Required before any clinical task is accepted:

- **Identity and provenance:** `dataset_id@version`, immutable once used for a gate (§2).
- **Lawful source:** synthetic or consented, never real identifiable records (§2, CT-01). The
  30–50 role-played consultations in AI-SCRIBE §4 and the 30-first-read / 100-production minimum in
  EVALUATION-FRAMEWORK §2 are **proposed, not decided**; variance is unmeasured.
- **Split and stratification:** dev / held-out; held-out never used for prompt tuning; stratified
  by language (Urdu / English / mixed), specialty, length and negation cases (§2).
- **Answer keys:** written by a clinician, with disagreements recorded (§2). This depends on C3.
- **Contamination:** no evaluation case appears in any prompt example (§2).
- **Metrics:** WER, clinical concept error rate, critical omission rate, hallucination rate,
  negation accuracy, medication/dose extraction, structured-field accuracy and human correction
  rate (AI-SCRIBE §4; EVALUATION-FRAMEWORK §3).
- **Hallucination sets:** probe, injection and null sets, with every generated fact checked against
  the source (EVALUATION-FRAMEWORK §4); a hallucinated medication or dose is never allowed above
  zero (§5).
- **Thresholds:** derived from the measured distribution plus a safety margin, per task; clinical-
  critical errors are 0 tolerated, no averaging (§5). Any number written before the run is
  invention — AI-SCRIBE §4 says exactly that.
- **Evaluation record:** dataset version, model, prompt version, run date, per-metric result,
  reviewer, decision and diff from the previous run (§6).

**Unblock proof:** dataset artifact + provenance, clinician answer keys, a harness run with recorded
metrics, a threshold document signed by the named reviewer, and a stored evaluation record.
**No-go:** no acceptance, no "works in Urdu", no "ambient documentation" claim until this exists
(AI-SCRIBE §6).

**Gap rows:** G-71 (primary), G-68/G-63 (reviewer), G-69 (harness prerequisite).

## C3 — Named reviewer

**Status: BLOCKED.** "Reviewer: none named" in EVALUATION-FRAMEWORK §7; "No clinician reviewer" in
AI-SCRIBE §5; CA-01 requires a named clinical owner **before development**; G-68 names the missing
clinical safety officer.

Roles that must be filled by named people, from
[MODEL-GOVERNANCE.md](../constitution/06-ARTIFICIAL-INTELLIGENCE/MODEL-GOVERNANCE.md) §4:

| Role | Responsibility | Current state |
|---|---|---|
| Task owner (engineering) | evaluation run, registry row, cost model | `BLOCKED` — no named owner for `draft_note` in the reviewed sources |
| Clinical reviewer | signs off clinical-task acceptance criteria | `BLOCKED` — none named |
| Founder | approves any new provider or jurisdiction | role exists; specific approval for a speech provider `[UNVERIFIED]` |

Also distinct and not to be conflated: G-68 clinical safety officer (quarterly hazard review) and
G-63 terminology reviewer (a separate `terminology.review` grant). The founder's MD co-founder is
not assumed to be any of these — that assignment is `[UNVERIFIED]` and must be made explicitly.

**Unblock proof:** a name and role recorded against the dataset answer keys, the threshold decision
and the evaluation record; the named reviewer's sign-off on the acceptance criteria before code;
a review cadence. If the workstation must enforce the role, the permission grant is `[UNVERIFIED]`
and is not widened without a decision.

**Gap rows:** G-71, G-68, G-63.

## C4 — Prompt registry

**Status: BLOCKED.** AI-GATEWAY §5: "No prompt registry" — A-02 has nowhere to load from; G-69.

A-02 forbids inline prompt strings in product code; MG-05 requires prompt changes to be versioned
and evaluated like model changes. The registry row for `draft_note` must therefore be able to hold:
prompt id and version, owning task id, template, output-schema id, model-policy reference,
tool-policy reference (empty for `draft_note` per the task registry), evaluation-record reference,
approver and status. The gateway must load it by id **and version**, and write that version into the
audit row (A-06). This field list is a requirement derived from those rules, not a description of
an existing store.

**Unblock proof:** a non-clinical plumbing proof that loads a prompt by id/version and records the
version in the audit row; a changed prompt re-runs the task evaluation and is blocked on regression.
Until C1 and C2 close, no clinical prompt is approved and no version is used on patient data.

**Gap rows:** G-69 (primary), G-71 (evaluation of prompt changes), G-73 (budget policy).

## C5 — Draft-until-signed UI

**Status: BLOCKED.** G-72, S1: no draft/signed distinction exists for generated text. No browser
observation or screenshot proves one; that is `[UNVERIFIED]` by absence of evidence, but the gap
register states it as absent.

Required behaviour, restated from the constitution:

- State machine `draft → edited → approved → signed`; only `signed` content is a clinical fact
  ([AI-CONSTITUTION.md](../constitution/06-ARTIFICIAL-INTELLIGENCE/AI-CONSTITUTION.md) §Draft-until-signed).
- Draft text visually distinct from signed text; a discarded draft leaves an audit row (same).
- Provenance on every draft: model, prompt version, audio hash and duration (SC-08); the clinician
  can see which sentences came from the model versus their own edits (SC-09).
- Draft output cannot be written into `encounters` except through the normal draft path (SC-03);
  extracted medications and doses stay suggestions, never auto-created `medication_requests`
  (SC-07).
- Generated text renders as text, never HTML (AI-CONSTITUTION §Security; AIS-02); a refusal is a
  valid output, not an error (CA-05); the source of every factual claim is shown (CA-03).
- With the gateway down, clinical workflows still work (CA-06/RL-08).

**Unblock proof:** a browser test on seeded, synthetic text showing draft surface → edit → signed
surface, sentence-level origin, provenance fields and a discard audit row. A human screen-reader or
usability session is still `[UNVERIFIED]` — the repository has automated axe coverage only
([REMAINING.md](../REMAINING.md) §Claims).

**Gap rows:** G-72 (primary), G-69 (audit/provenance source), G-68 (signing authority).

---

## Supporting inputs still open

| Input | Status | Source |
|---|---|---|
| Recording consent purpose, expiry and storage-only-if-consented (SC-01/SC-02) | `[UNVERIFIED]` against live schema/UI — the reviewed docs state the requirement, not its implementation | AI-SCRIBE §3 |
| Discard-after-transcription log (SC-02) | `[UNVERIFIED]` | AI-SCRIBE §3 |
| ASR Urdu/code-switch quality evidence | `BLOCKED` | AI-SCRIBE §5 |
| Cost budget per facility | `BLOCKED` | AI-GATEWAY §5, G-73 |
| Regulatory determination for a clinical AI feature | `BLOCKED` — `[PENDING LEGAL/REGULATORY]` | CLINICAL-AI §5 |
| De-identification for the research engine | `BLOCKED`, out of scope for Scribe | G-74, G-47 |
| Production region decision | `BLOCKED` — `[PENDING LEGAL]` | PROCESSORS §2 |

## Order of unblocking

1. C1 provider terms and C3 named reviewer — human/legal walls, no code.
2. C2 dataset, clinician answer keys, harness run, thresholds from the measurement.
3. C4 versioned prompt registry, with evaluation of prompt changes.
4. C5 draft-until-signed UI, proven from seeded synthetic text.
5. Only then a non-clinical plumbing proof; a clinical pilot is a separate decision.

## This document does not authorize

Building an integration; contacting a speech or LLM provider; sending audio, record text or PHI to
any third party; storing an API key; setting an invented evaluation threshold; naming a reviewer
without their agreement; calling output a clinical fact; or claiming "ambient documentation" or
"works in Urdu". See AI-SCRIBE §6 and the escalation rule in
[`BACKEND-COMPLETION-MASTER-PROMPT.md` §9](../prompts/BACKEND-COMPLETION-MASTER-PROMPT.md):
a provider contract or a clinical/legal ruling stops the lane.

## Verification performed for this document

- `find /Users/mac/Founder-OS/WUMI/wumi-hive/workspaces/06-ai/wumi-platform -type d -path '*/docs/ai'`
  → no such directory before this file; created here only.
- `grep -ril "ai/v1|draft_note|phi_permitted|ai_scribe|asr" apps scripts` → one incidental
  `apps/hospital-web/package-lock.json` hit; no application source hit. No gateway, adapter or
  Scribe code exists.
- No tests: document-only. No network call, no provider contacted, no push.
