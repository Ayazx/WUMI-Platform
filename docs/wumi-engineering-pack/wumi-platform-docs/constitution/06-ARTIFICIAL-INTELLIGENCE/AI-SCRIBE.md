# AI Scribe

Doc ID: WUMI-AI-004 · v1.0 · Status: specification. Nothing is built.

## 1. Scope

Turn a recorded consultation into a **draft** note the clinician edits and signs.
Not a chatbot, not an autonomous documenter.

## 2. Pipeline

```
mic → consent + notice → audio capture → VAD/denoise → ASR (Urdu/English/code-switch)
    → speaker turns → clinical concept extraction → SOAP draft
    → schema validation → clinician edit → sign → provenance
```

## 3. Hard requirements

- **SC-01** Explicit patient consent before recording; recorded in `consents`
  with a purpose and an expiry. No recording without it.
- **SC-02** Audio is stored only if the patient consents to storage; otherwise it
  is discarded after transcription and that discard is logged.
- **SC-03** The output is a draft. It cannot be written into `encounters` except
  through the normal draft path, and it is visibly marked until signed (A-01).
- **SC-04** Never invent symptoms, findings, diagnoses, medications, or vitals.
- **SC-05** Preserve negation ("no chest pain") and uncertainty ("possible").
- **SC-06** Mark inaudible or ambiguous segments as `[unclear 00:12]` rather than
  guessing.
- **SC-07** Extracted medications and doses are suggestions attached to the draft,
  never auto-created `medication_requests`.
- **SC-08** Every draft carries model, prompt version, audio hash, and duration.
- **SC-09** A clinician must be able to see which sentences came from the model
  versus their own edits.
- **SC-10** No audio leaves the facility unless the provider is PHI-permitted and
  the patient has consented to that processing location.

## 4. Evaluation (before any pilot)

Metrics per `EVALUATION-FRAMEWORK.md`: word error rate, clinical concept error
rate, critical omission rate, hallucination rate, negation accuracy, medication
extraction accuracy, speaker attribution, structured-field accuracy, human
correction rate.

**No thresholds are set yet.** Setting them from memory would be invention. The
threshold-setting step is: collect 30–50 consented, synthetic or role-played
consultations (Urdu, English, mixed), have a clinician score them, then set the
thresholds from the observed distribution with a safety margin.

## 5. Blockers

| Blocker | Consequence |
|---|---|
| No ASR provider with Urdu/code-switch quality evidence | cannot start |
| No PHI-permitted speech provider | SC-10 cannot pass |
| No evaluation set | no acceptance possible |
| No clinician reviewer | no sign-off |

## 6. What must not be claimed

"Ambient documentation" and "works in Urdu" are not claims Wumi may make until
§4 has numbers.
