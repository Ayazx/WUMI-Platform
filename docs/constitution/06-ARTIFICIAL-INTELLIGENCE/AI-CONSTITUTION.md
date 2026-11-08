# AI Constitution and Gateway

Doc ID: WUMI-AI-001 · v1.1 · Status: design in force · implementation: absent.

**Document set.**

| File | Covers |
|---|---|
| `AI-GATEWAY.md` | request contract, 11-step pipeline, task registry, provider abstraction |
| `MODEL-GOVERNANCE.md` | registry fields, per-task approval, prompt versioning, roles |
| `AI-SCRIBE.md` | audio → draft note, 10 hard requirements, consent, blockers |
| `RESEARCH-ENGINE.md` | source tiers, citation integrity, retrieval pipeline |
| `CLINICAL-AI.md` | the five categories, permitted capabilities and boundaries, prohibited uses |
| `EVALUATION-FRAMEWORK.md` | datasets, metrics, hallucination probes, threshold policy |
| `AI-SECURITY.md` | OWASP LLM mapping, 8 rules, tool allow-listing |

## The one law

**AI drafts. A named clinician signs.** No model output enters a clinical record
without an identified human approval, and the record must show which parts were
drafted, by which model, from which inputs.

## Gateway, not chatbots

Every AI capability goes through one gateway. A feature that calls a provider SDK
directly from a screen is rejected in review.

```
UI → POST /ai/v1/tasks/{task} → gateway → provider adapter → validated output
                                     ├── prompt registry (versioned)
                                     ├── context builder (permission-filtered)
                                     ├── tool policy (allow-list per task)
                                     ├── output schema validation
                                     ├── safety + PHI checks
                                     ├── metering (tokens, cost, latency)
                                     └── audit row (task, model, prompt id, actor)
```

## Gateway responsibilities (all MUST)

- A-01 Resolve the caller's facility and permissions **before** building context;
  never send a record the caller could not read.
- A-02 Load a versioned prompt from the registry by id — no inline prompt strings
  in product code.
- A-03 Validate the response against a JSON schema; a schema failure is a failed
  task, not a partial answer.
- A-04 Normalise provider errors into `{code, retryable, detail}` and fall back
  only on retryable classes.
- A-05 Meter tokens, cost, and latency per task and per facility.
- A-06 Write an audit row for every call: actor, task, model, prompt version,
  input hash, output hash, latency, cost, approval state.
- A-07 Refuse to run a task whose provider has no signed data-processing terms.

## Draft-until-signed state machine

`draft → edited → approved → signed`. Only `signed` content is a clinical fact.
The UI MUST visually distinguish draft text (draft watermark / distinct surface)
from signed text. A draft that is discarded leaves an audit row.

## Clinical safety rules for generated text

- Never invent vitals, findings, diagnoses, or medications.
- Preserve negation ("no chest pain") and uncertainty ("possible").
- If the input is ambiguous, the output says so; it does not pick an
  interpretation.
- Extracted medications and doses are suggestions attached to the draft, never
  written into `medication_requests` automatically.

## Evaluation (before any clinical task ships)

Per task, on a held-out synthetic set: schema validity, factual consistency
against the source note, critical-omission rate, hallucination rate,
negation accuracy, and cost per encounter. Thresholds are set per task in
`06-ARTIFICIAL-INTELLIGENCE/EVALUATION-FRAMEWORK.md`; until that file has numbers,
no clinical AI task ships. General benchmark scores are not acceptance evidence.

## Security

- Prompt injection is treated as untrusted input, including text inside a patient
  record. Tool calls are allow-listed per task; a summarisation task has no write
  tools at all.
- No PHI to a provider without contractual controls; the gateway enforces a
  per-provider PHI policy flag.
- Model output is rendered as text, never as HTML.
