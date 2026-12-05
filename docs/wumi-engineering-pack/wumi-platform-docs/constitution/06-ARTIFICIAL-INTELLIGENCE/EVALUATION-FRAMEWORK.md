# Evaluation Framework

Doc ID: WUMI-AI-007 · v1.0 · Status: framework defined; **no dataset exists**, so
**no thresholds are set**. A number invented without data is worse than a blank.

## 1. The gate

A task ships only when it has:

1. a dataset with a version and a provenance record;
2. a scoring rubric and a named human reviewer;
3. a measured baseline for the current (or no) system;
4. a threshold derived from that measurement plus a safety margin;
5. a regression run on every model or prompt change.

## 2. Dataset requirements

| Requirement | Detail |
|---|---|
| Synthetic or consented | never real identifiable records (CT-01) |
| Versioned | `dataset_id@version`, immutable once used for a gate |
| Split | dev / held-out; held-out is never used for prompt tuning |
| Stratified | language (Urdu / English / mixed), specialty, length, negation cases |
| Answer key | written by a clinician; disagreements recorded |
| Contamination | no evaluation case appears in any prompt example |

Proposed minimum: 30 cases per task for a first read, 100 for a production gate.
Proposed, because variance is unknown until measured.

## 3. Metrics per task type

**Scribe / drafting** — word error rate; clinical concept error rate (symptom,
finding, medication, dose); critical omission rate; hallucination rate; negation
accuracy; medication/dose extraction; structured-field accuracy; human correction
rate (edit distance, time-to-sign).

**Coding assistance** — top-1 / top-3 accuracy against clinician-confirmed codes;
unsafe suggestion rate (a code implying a condition the record does not support).

**Research / synthesis** — citation validity (must be 100%); claim-support rate;
contradiction recall; retrieval recall against a hand-built key.

**Summarisation** — factual consistency against the source note; omission of
critical facts; no added facts.

## 4. Hallucination testing

Hallucination is measured, not sampled by eye.

1. **Probe set** — notes where a plausible-but-wrong fact would be tempting:
   a patient with no allergies, a normal exam, a negative finding.
2. **Injection set** — a note containing a distractor ("patient denies chest
   pain") that must not become "chest pain".
3. **Null set** — audio with silence or off-topic conversation; the output must
   contain nothing clinical.
4. **Scoring** — every generated fact is checked against the source. Any fact
   with no source is a hallucination, counted.
5. **Critical vs non-critical** — a hallucinated medication or dose is counted
   separately and is never allowed at any rate above zero for a shipping task.

## 5. Threshold policy

- Clinical-critical errors (wrong medication, wrong dose, wrong patient, invented
  finding): **0 tolerated**, no exceptions, no averaging.
- Non-critical errors: threshold set per task from the measured distribution.
- A model or prompt change that worsens any metric beyond the threshold is
  blocked, regardless of improvements elsewhere.

## 6. Reporting

Each evaluation produces a record: dataset version, model, prompt version, run
date, per-metric result, reviewer, decision (approve / block), and the diff
against the previous run. The record lives beside the model registry row.

## 7. What is missing

| Item | State |
|---|---|
| Dataset | none |
| Answer keys | none |
| Reviewer | none named |
| Harness | none |
| Baseline | none |

Until these exist, no clinical AI task can be accepted, and none should be
built beyond a non-clinical plumbing proof.
