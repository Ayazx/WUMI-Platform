# Clinical AI

Doc ID: WUMI-AI-006 · v1.0 · Status: specification. Nothing clinical is deployed.

## 1. The five categories, never blurred

Every AI surface must declare which of these it is:

1. **Retrieved information** — came from a source, cited.
2. **Generated analysis** — the model's inference over retrieved/record data.
3. **Suggested action** — a recommendation, not applied.
4. **Clinician-confirmed decision** — a human said yes, attributed.
5. **Official clinical record** — signed, in the chart.

The UI must render 1–3 differently from 4–5. A suggestion that looks like a
record is a release blocker (HS-01 in `08-SECURITY-AND-PRIVACY`).

## 2. Permitted clinical assistance (each with a boundary)

| Capability | Boundary |
|---|---|
| Record summarisation | reads only what the caller can read; output is a draft summary, never written into the chart |
| Differential diagnosis support | returns a list with "consider" framing; never a single diagnosis; never a treatment order |
| Coding assistance | suggests ICD-10 codes with confidence and the supporting text; clinician confirms |
| Guideline retrieval | cites the guideline and version; no paraphrase presented as the guideline |
| Drug information | cites a reference; interaction facts come from `drug_interactions`, not from model memory |
| Report drafting | draft only; a lab professional signs |

## 3. Prohibited

- Autonomous diagnosis, prescribing, dosing, or triage decisions.
- Writing any clinical table directly.
- Presenting model memory as a drug interaction or a dosage.
- Generating a patient-facing instruction without human review.
- Using patient data for training without explicit consent and de-identification
  (P-10).

## 4. Rules

- **CA-01** A clinical AI feature has a named clinical owner and a written
  acceptance criterion before development.
- **CA-02** Output is draft until a named clinician signs (A-01).
- **CA-03** The interface shows the source of every factual claim.
- **CA-04** The system logs model, prompt version, inputs hash, and approver.
- **CA-05** A refusal ("I cannot answer from the available record") is a valid,
  expected output and must be rendered as such, not as an error.
- **CA-06** Degradation: with the gateway down, every clinical workflow still
  works (RL-08).

## 5. Regulatory position

`[PENDING LEGAL/REGULATORY]`. Whether a given clinical AI feature makes Wumi a
regulated medical device depends on jurisdiction and on the feature's claims. No
regulatory status is claimed. Any feature that would require clearance is
blocked until that determination exists.

## 6. Blockers

| Blocker | Consequence |
|---|---|
| No clinical owner | CA-01 cannot be met |
| No evaluation dataset | no acceptance |
| No regulatory determination | feature may be unshippable |
| No draft/signed UI | CA-02 cannot be met |
