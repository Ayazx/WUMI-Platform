# Model Governance

Doc ID: WUMI-AI-003 · v1.0 · Status: policy in force; no model is in production.

## 1. The rule that governs every model change

A newer model is not an upgrade. It is a new component that must pass the same
acceptance as the previous one on Wumi's own tasks (`EVALUATION-FRAMEWORK.md`).

No model enters production because it scores well on a public benchmark.

## 2. Registry (what must exist per model)

| Field | Why |
|---|---|
| provider, model id, version/date | reproducibility |
| capability flags (context, JSON mode, tool calling, streaming) | routing |
| PHI policy: permitted / not permitted, with contract reference | A-07 |
| region and data-retention terms | `PRIVACY.md` §3 |
| cost per 1k input/output tokens | budgeting |
| latency p50/p95 on Wumi tasks | routing |
| evaluation record: dataset version, scores, date, approver | the actual gate |
| status: candidate / approved-for-task / retired | control |

## 3. Rules

- **MG-01** A model is approved **per task**, not globally. A model good at
  summarisation is not thereby approved for coding suggestions.
- **MG-02** Every model has a pinned version in the registry. "latest" is not a
  version.
- **MG-03** A provider change requires an ADR (new processor, new jurisdiction).
- **MG-04** A model update re-runs the task's evaluation. A regression beyond
  the task's threshold blocks promotion.
- **MG-05** Prompt changes are versioned and evaluated like model changes.
- **MG-06** A retired model's outputs remain readable and attributable; the
  registry keeps the row.
- **MG-07** Self-hosted models follow the same registry; "we host it" is not an
  exemption from evaluation.

## 4. Roles

| Role | Responsibility |
|---|---|
| Task owner (engineering) | evaluation run, registry row, cost model |
| Clinical reviewer | signs off clinical-task acceptance criteria |
| Founder | approves any new provider or jurisdiction |

## 5. Current state

| Item | State |
|---|---|
| Registry | does not exist |
| Approved models | none |
| Providers with PHI terms | none verified |
| Cost model | none |
| Evaluation harness | does not exist |

This is honest: the AI constitution is a specification, not a description of a
running system.
