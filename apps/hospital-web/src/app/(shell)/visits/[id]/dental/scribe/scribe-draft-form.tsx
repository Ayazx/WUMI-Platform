"use client";

import { useState, type FormEvent } from "react";
import { Banner } from "@/components/ui/banner";
import { SectionCard } from "@/components/ui/section-card";
import type { ScribeDraft } from "@/lib/dental-scribe-provider.mjs";

const headings: Record<keyof ScribeDraft, string> = {
  reported_concerns: "Reported concerns",
  observed_findings: "Documented findings",
  care_discussed: "Care discussed or performed",
  follow_up_discussed: "Follow-up discussed",
  review_flags: "Ambiguities to review",
};
const button = "rounded-[var(--radius-sm)] border border-line bg-raised px-3 py-2 text-sm font-semibold text-ink disabled:opacity-50";

export function ScribeDraftForm({ encounterId, audioEnabled }: { encounterId: string; audioEnabled: boolean }) {
  const [transcript, setTranscript] = useState("");
  const [draft, setDraft] = useState<ScribeDraft | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ tone: "info" | "warn"; text: string } | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>, mode: "transcribe" | "draft") {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const body = new FormData(form);
    body.set("mode", mode);
    setBusy(true);
    setDraft(null);
    setResult(null);
    try {
      const response = await fetch(`/visits/${encounterId}/dental/scribe/generate`, {
        method: "POST", body, cache: "no-store", redirect: "error",
      });
      const value = await response.json();
      if (!response.ok) {
        const message = value.error === "rate_limited"
          ? "The drafting limit has been reached. Document the visit manually or try later."
          : value.error === "input"
            ? "Check the consent checkbox and the transcript or file limits."
            : "The request could not be completed. Verify visit access, or document the visit manually.";
        setResult({ tone: "warn", text: message });
      } else if (value.mode === "transcribe" && typeof value.transcript === "string") {
        setTranscript(value.transcript);
        setResult({ tone: "info", text: "Review and correct the transcript below before requesting a draft." });
      } else if (value.mode === "draft" && value.draft) {
        setDraft(value.draft);
        setResult({ tone: "info", text: "Draft ready to review." });
      }
    } catch {
      setResult({ tone: "warn", text: "The service did not respond. The visit can still be documented manually." });
    } finally {
      form.reset();
      setBusy(false);
    }
  }

  const hasItems = draft && Object.values(draft).some(items => items.length > 0);

  return (
    <div className="space-y-5">
      <p className="rounded-[var(--radius-sm)] border border-line bg-raised px-4 py-3 text-sm">
        This workspace sends the material you submit to the facility’s approved OpenAI service for transcription or drafting.
        Remove identifying details where possible. Review and transfer any verified content into the visit yourself.
      </p>
      {audioEnabled && (
        <SectionCard>
          <h2 className="text-lg font-semibold">Transcribe a short recording</h2>
          <p className="mt-1 text-sm text-ink-3">Upload a PCM WAV recording up to 2 minutes and 2 MiB. The text opens below for review.</p>
          <form className="mt-4 space-y-4" onSubmit={event => void submit(event, "transcribe")}>
            <div className="space-y-1">
              <label htmlFor="scribe-audio" className="text-sm font-semibold">Recording</label>
              <input id="scribe-audio" name="audio" type="file" required disabled={busy}
                accept=".wav,audio/wav,audio/x-wav"
                className="block w-full rounded-[var(--radius-sm)] border border-line bg-surface px-3 py-2 text-sm" />
            </div>
            <label className="flex items-start gap-2 text-sm">
              <input className="mt-1" type="checkbox" name="consent" value="verified" required disabled={busy} />
              I verified permission to record and to send this audio to the approved external transcription service.
            </label>
            <button className={button} disabled={busy} type="submit">Transcribe recording</button>
          </form>
        </SectionCard>
      )}
      {result && (result.tone === "warn"
        ? <Banner key={result.text} tone="warn">{result.text}</Banner>
        : <p role="status" className="text-sm font-semibold">{result.text}</p>)}
      <SectionCard>
        <h2 className="text-lg font-semibold">Generate a visit draft</h2>
        <form className="mt-4 space-y-4" onSubmit={event => void submit(event, "draft")}>
          <div className="space-y-1">
            <label htmlFor="scribe-transcript" className="text-sm font-semibold">Reviewed transcript</label>
            <textarea id="scribe-transcript" name="transcript" rows={7} maxLength={12000} required disabled={busy}
              className="block w-full rounded-[var(--radius-sm)] border border-line bg-surface px-3 py-2"
              value={transcript} onChange={event => { setTranscript(event.target.value); setDraft(null); }}
              placeholder="Paste a transcript or review the transcription above." />
          </div>
          <label className="flex items-start gap-2 text-sm">
            <input className="mt-1" type="checkbox" name="consent" value="verified" required disabled={busy} />
            I verified this transcript is for the current visit and the patient or authorized representative permits this external drafting request.
          </label>
          <div className="flex flex-wrap gap-2">
            <button className={button} disabled={busy} type="submit">{busy ? "Processing…" : "Generate draft for review"}</button>
            <button className={button} disabled={busy} type="button" onClick={() => {
              setTranscript(""); setDraft(null); setResult(null);
            }}>Clear workspace</button>
          </div>
        </form>
      </SectionCard>
      {draft && (
        <SectionCard>
          <h2 className="text-lg font-semibold">Draft for clinician review</h2>
          <p className="mt-1 text-sm text-ink-3">Check the source, speaker, tooth, timing, negation and omissions before documenting the visit.</p>
          {hasItems ? (
            <div className="mt-4 space-y-4">
              {(Object.keys(headings) as (keyof ScribeDraft)[]).map(key => draft[key].length > 0 && (
                <section key={key}>
                  <h3 className="font-semibold">{headings[key]}</h3>
                  <ul className="mt-1 space-y-2">
                    {draft[key].map((item, index) => (
                      <li key={index} className="rounded-[var(--radius-sm)] border border-line px-3 py-2">
                        <p>{item.statement}</p>
                        <blockquote className="mt-1 text-sm text-ink-3">{item.evidence}</blockquote>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          ) : <p className="mt-4 text-sm text-ink-3">The service found no source-linked details to include.</p>}
        </SectionCard>
      )}
    </div>
  );
}
