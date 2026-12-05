# AI Gateway

Doc ID: WUMI-AI-002 · v1.0 · Status: design. **No gateway exists.**

## 1. Contract

```
POST /ai/v1/tasks/{task}
{ input, context_refs[], facility_id, idempotency_key }
→ { status, output, provenance{model,prompt_version,input_hash}, usage{tokens,cost,ms}, approval_state }
```

The caller never names a model. The caller names a **task**; the gateway chooses
the model, the prompt, and the tools.

## 2. Request pipeline (each step is a MUST)

1. **Authenticate** the caller from the session; resolve facility and role.
2. **Authorize** the task: a task declares required permissions; a caller
   without them is refused before any context is built.
3. **Build context** from permitted records only — never a record the caller
   could not read (A-01).
4. **Load the prompt** by id and version from the registry (A-02).
5. **Select the model** by task policy (cost, latency, capability, PHI flag).
6. **Call** the provider through an adapter with a timeout and a circuit breaker.
7. **Validate** the output against a JSON schema (A-03).
8. **Sanitize** output for rendering: text only, no HTML, no tool instructions.
9. **Meter** tokens, cost, latency per task and facility (A-05).
10. **Audit** one row: actor, task, model, prompt version, input hash, output
    hash, latency, cost, approval state (A-06).
11. **Return** with `approval_state = "draft"` unless the task is non-clinical.

## 3. Task registry (the only allowed entry points)

| Task | Clinical? | Tools | Output |
|---|---|---|---|
| `summarize_record` | yes | read-only context | draft text |
| `draft_note` (Scribe) | yes | none | SOAP draft |
| `suggest_codes` | yes | terminology lookup | code list, marked suggestion |
| `summarize_guideline` | no | web/doc retrieval | text + citations |
| `research_query` | no | retrieval | cited synthesis |
| `translate_patient_instructions` | yes | none | text, human-reviewed |

A task not in this table cannot be called. Adding one is an ADR.

## 4. Provider abstraction

- Adapters implement one interface: `complete(request) → {text, json?, usage}`.
- Provider capabilities are declared (context window, structured output, PHI
  policy signed, region).
- **AG-01** Fallback only across providers that are permitted for the task's
  PHI class. Falling back to a non-permitted provider is a data breach.
- **AG-02** A provider without signed data-processing terms is disabled for
  clinical tasks by configuration, not by hope (A-07).

## 5. What blocks implementation

| Blocker | Why |
|---|---|
| No provider contract with PHI terms | A-07 cannot be satisfied |
| No evaluation dataset | a clinical task cannot be accepted without one |
| No cost budget per facility | metering exists but no limit policy |
| No prompt registry | A-02 has nowhere to load from |
