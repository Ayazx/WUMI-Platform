"use client";

import { useState } from "react";
import { Sparkles } from "lucide-react";
import { useHydrated } from "@/lib/use-hydrated";

type SoapTemplate = {
  id: string;
  label: string;
  reason: string;
  note: string;
};

const TEMPLATES: readonly SoapTemplate[] = [
  {
    id: "urti",
    label: "URTI / Viral Fever",
    reason: "URTI / Viral fever",
    note: "Subjective\nSymptoms, onset and duration:\n\nObjective\nVitals and examination findings:\n\nAssessment\nClinical impression:\n\nPlan\nTreatment, advice and follow-up:",
  },
  {
    id: "htn",
    label: "Hypertension Follow-up",
    reason: "Hypertension follow-up",
    note: "Subjective\nHome blood pressure readings, symptoms and adherence:\n\nObjective\nBlood pressure and examination findings:\n\nAssessment\nBlood pressure control:\n\nPlan\nMedication review, advice and follow-up:",
  },
  {
    id: "t2dm",
    label: "Type 2 Diabetes Review",
    reason: "Type 2 diabetes review",
    note: "Subjective\nSymptoms, glucose readings and current treatment:\n\nObjective\nExamination and available results:\n\nAssessment\nGlycaemic control:\n\nPlan\nTreatment review and follow-up:",
  },
];

type SoapQuickFillProps = {
  noteId?: string;
  assessmentId?: string;
  reasonId?: string;
};

function fillField(
  el: HTMLInputElement | HTMLTextAreaElement | null,
  value: string,
) {
  if (!el) return;
  el.value = value;
  el.dispatchEvent(new Event("input", { bubbles: true }));
  el.dispatchEvent(new Event("change", { bubbles: true }));
}

/**
 * Compact 1-click SOAP quick-fill chips for encounter documentation.
 * Populates the existing uncontrolled form inputs without changing field names or submit flow.
 */
export function SoapQuickFill({
  noteId = "encounter-note",
  reasonId = "encounter-reason",
}: SoapQuickFillProps) {
  const hydrated = useHydrated();
  const [feedback, setFeedback] = useState("");

  function applyTemplate(tpl: SoapTemplate, form: HTMLFormElement | null) {
    if (!form) return;
    const note = form.elements.namedItem("note");
    const reason = form.elements.namedItem("reason");
    if (!(note instanceof HTMLTextAreaElement) || note.id !== noteId) return;
    if (note.value.trim()) {
      setFeedback(
        "Your note already contains text. Templates fill an empty clinical note.",
      );
      return;
    }
    fillField(note, tpl.note);
    if (
      reason instanceof HTMLInputElement &&
      reason.id === reasonId &&
      !reason.value.trim()
    ) {
      fillField(reason, tpl.reason);
    }
    setFeedback("Outline added. Enter the patient’s findings before saving.");
    note.focus();
  }

  return (
    <div className="print:hidden flex flex-wrap items-center gap-2">
      <span className="inline-flex items-center gap-1 font-mono text-[11px] font-medium uppercase tracking-[0.1em] text-ink-3">
        <Sparkles className="h-3 w-3 text-accent-ink" aria-hidden="true" />
        SOAP templates
      </span>
      {TEMPLATES.map((tpl) => (
        <button
          key={tpl.id}
          type="button"
          disabled={!hydrated}
          onClick={(event) => applyTemplate(tpl, event.currentTarget.form)}
          className="min-h-9 rounded-[var(--radius-sm)] border border-line-strong bg-sunken px-3 py-1.5 text-xs font-medium text-ink-2 hover:bg-hover disabled:opacity-50"
        >
          {tpl.label}
        </button>
      ))}
      {feedback && (
        <span role="status" className="basis-full text-xs text-ink-2">
          {feedback}
        </span>
      )}
    </div>
  );
}
