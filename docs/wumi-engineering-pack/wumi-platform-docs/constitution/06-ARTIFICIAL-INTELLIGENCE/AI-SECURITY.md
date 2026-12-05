# AI Security

Doc ID: WUMI-AI-008 · v1.0 · Threat model for the gateway, not for the model's
training. Maps to the OWASP Top 10 for LLM Applications categories.

## 1. Threats and controls

| Threat (OWASP LLM category) | Concrete risk at Wumi | Control |
|---|---|---|
| Prompt injection (LLM01) | text inside a patient note instructs the model to ignore rules or call a tool | treat all record text as untrusted; tools allow-listed per task; no write tools on read tasks |
| Insecure output handling (LLM02) | model returns HTML/JS or a link that renders | render as text only; no `dangerouslySetInnerHTML`; sanitize links |
| Training-data poisoning (LLM03) | a poisoned document in a research corpus | source allow-list; provenance per chunk; no user uploads into retrieval without review |
| Model denial of service (LLM04) | a huge context or a loop burns cost and quota | token budget per request; timeout; per-facility rate limit |
| Supply chain (LLM05) | a provider SDK or plugin is compromised | minimal dependencies; pinned versions; provider egress allow-list |
| Sensitive information disclosure (LLM06) | the model repeats another patient's data from context | context built only from permitted records; no cross-patient context; output scanned for identifiers not in the input |
| Insecure plugin design (LLM07) | a tool executes with the user's authority | tools run as the gateway's scoped identity, never the caller's, and re-check permission |
| Excessive agency (LLM08) | the model takes an action instead of proposing one | no write tools in clinical tasks; every action is human-confirmed |
| Overreliance (LLM09) | a clinician accepts a wrong draft | draft marking, source display, correction logging |

## 2. Rules

- **AIS-01** A task's tool list is explicit and empty by default.
- **AIS-02** No model output is executed, evaluated as code, or used to build a
  query.
- **AIS-03** Context is permission-filtered before it leaves the database.
- **AIS-04** Output is scanned for identifiers that were not in the input; a hit
  fails the task rather than being shown.
- **AIS-05** Token, cost, and rate limits are enforced per facility.
- **AIS-06** Provider egress is allow-listed; an unknown host is a configuration
  error, not a fallback.
- **AIS-07** Prompt injection tests are part of the task's evaluation set
  (`EVALUATION-FRAMEWORK.md` §4).
- **AIS-08** Model output is never logged in full; log hashes plus the audit row.

## 3. What does not exist yet

No gateway, so none of these controls are implemented. They are the acceptance
criteria for the first gateway slice, not a description of one.
