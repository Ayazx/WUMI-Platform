# Research Engine

Doc ID: WUMI-AI-005 · v1.0 · Status: specification. Nothing is built.

## 1. Purpose

Retrieve, organise, and synthesise published medical evidence with **verifiable
citations**. It is a research assistant, not a clinical decision-maker.

## 2. Source tiers

| Tier | Sources | Use |
|---|---|---|
| 1 | PubMed/MEDLINE, Cochrane, WHO, national guidelines | primary evidence |
| 2 | Europe PMC, ClinicalTrials.gov, publisher full text where licensed | supplementary |
| 3 | preprints, conference abstracts | must be labelled as such |

Each source adapter declares: base URL, auth, rate limit, licence, and whether
full text is available. **None of these adapters exist.**

## 3. Integrity rules

- **RE-01** Every claim in a synthesis cites a retrieved record. A sentence
  without a resolvable identifier is not allowed in output.
- **RE-02** Citations are verified: the identifier must resolve, the title and
  year must match the retrieved metadata. Fabricated citations are a release
  blocker.
- **RE-03** Distinguish: published finding vs guideline recommendation vs
  generated inference. Never merge them into one voice.
- **RE-04** Preserve contradictory findings; do not average them away.
- **RE-05** State publication date and study type for each cited work.
- **RE-06** Correlation is never reported as causation.
- **RE-07** A preprints-only answer says so.
- **RE-08** Output is for a professional audience; it is not patient-facing
  advice and is labelled as such.

## 4. Retrieval pipeline

```
query → expansion (synonyms, MeSH) → multi-source search → dedupe by DOI/PMID
      → rank → fetch abstract/full text (licence-gated) → chunk → extract
      → evidence table (claim, source, strength, limitations) → synthesis
      → citation check → output
```

## 5. Evaluation

- Retrieval recall on a fixed question set (measured against a hand-built answer
  key).
- Citation validity: % of citations that resolve and match. Target must be
  **100%** — a wrong citation is worse than no answer.
- Contradiction recall: does the output include the known dissenting study?
- Hallucination rate: claims with no supporting source.

Numbers are set from the first run, not invented now.

## 6. Blockers

| Blocker | Consequence |
|---|---|
| No licensed full-text access | abstract-only synthesis |
| No evaluation question set | no acceptance |
| No PHI de-identification | cannot use Wumi patient data as research input (P-10) |
| No rate-limit handling | a provider will block the IP |
