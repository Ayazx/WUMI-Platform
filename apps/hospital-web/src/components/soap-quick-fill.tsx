"use client";

import { useState } from "react";
import { Sparkles } from "lucide-react";
import { useHydrated } from "@/lib/use-hydrated";

type SoapTemplate = {
  id: string;
  label: string;
  reason: string;
  note: string;
  assessment: string;
};

const TEMPLATES: readonly SoapTemplate[] = [
  {
    id: "urti",
    label: "URTI / Viral Fever",
    reason: "URTI / Viral fever",
    note: [
      "S: Fever, sore throat, and rhinorrhoea for 2 days. Denies dyspnoea, chest pain, or neck stiffness.",
      "O: Alert and hydrated. Mild pharyngeal erythema without exudates; chest clear to auscultation bilaterally.",
      "A: Acute upper respiratory tract infection (J06.9), likely viral.",
      "P: Supportive hydration, antipyretic PRN, rest, and return precautions for persistent high fever or shortness of breath.",
    ].join("\n"),
    assessment: "Acute upper respiratory tract infection (J06.9) — supportive management",
  },
  {
    id: "htn",
    label: "Hypertension Follow-up",
    reason: "Hypertension follow-up",
    note: [
      "S: Routine blood pressure review. Denies headache, visual disturbance, chest pain, or orthopnoea. Good medication adherence.",
      "O: Seated BP recorded in vitals. Cardiovascular exam: regular rate and rhythm, no murmurs, no peripheral oedema.",
      "A: Essential hypertension (I10), stable on current regimen.",
      "P: Continue antihypertensive therapy, reinforce low-sodium diet and home BP log, follow up in 4 weeks.",
    ].join("\n"),
    assessment: "Essential hypertension (I10) — continue therapy, review in 4 weeks",
  },
  {
    id: "t2dm",
    label: "Type 2 Diabetes Review",
    reason: "Type 2 diabetes review",
    note: [
      "S: Scheduled glycaemic review. Denies polyuria, polydipsia, hypoglycaemic episodes, or neuropathic foot symptoms.",
      "O: Vitals and weight reviewed. Foot inspection intact without ulceration or calluses.",
      "A: Type 2 diabetes mellitus (E11.9), routine follow-up.",
      "P: Review HbA1c and fasting glucose, reinforce nutrition and exercise plan, continue oral therapy, annual eye and foot screening.",
    ].join("\n"),
    assessment: "Type 2 diabetes mellitus (E11.9) — glycaemic monitoring and lifestyle plan",
  },
];

type SoapQuickFillProps = {
  noteId?: string;
  assessmentId?: string;
  reasonId?: string;
};

function fillField(el: HTMLInputElement | HTMLTextAreaElement | null, value: string) {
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
  assessmentId = "encounter-assessment",
  reasonId = "encounter-reason",
}: SoapQuickFillProps) {
  const hydrated = useHydrated();
  const [activeId, setActiveId] = useState<string | null>(null);

  function applyTemplate(tpl: SoapTemplate) {
    const noteEl =
      (document.getElementById(noteId) as HTMLTextAreaElement | null) ??
      (document.querySelector('textarea[name="note"]') as HTMLTextAreaElement | null);
    const assessmentEl =
      (document.getElementById(assessmentId) as HTMLTextAreaElement | null) ??
      (document.querySelector('textarea[name="assessment"]') as HTMLTextAreaElement | null);
    const reasonEl =
      (document.getElementById(reasonId) as HTMLInputElement | null) ??
      (document.querySelector('input[name="reason"]') as HTMLInputElement | null);

    if (reasonEl && !reasonEl.value.trim()) {
      fillField(reasonEl, tpl.reason);
    }
    fillField(noteEl, tpl.note);
    fillField(assessmentEl, tpl.assessment);
    noteEl?.focus();
    setActiveId(tpl.id);
  }

  return (
    <div className="print:hidden flex flex-wrap items-center gap-2">
      <span className="inline-flex items-center gap-1 font-mono text-[11px] font-medium uppercase tracking-[0.1em] text-ink-3">
        <Sparkles className="h-3 w-3 text-accent-ink" aria-hidden="true" />
        SOAP templates
      </span>
      {TEMPLATES.map((tpl) => {
        const selected = activeId === tpl.id;
        return (
          <button
            key={tpl.id}
            type="button"
            disabled={!hydrated}
            onClick={() => applyTemplate(tpl)}
            className={`rounded-full border px-2.5 py-1 text-xs font-medium transition-colors duration-150 disabled:opacity-50 ${
              selected
                ? "border-accent-ink/50 bg-accent-surface text-accent-ink"
                : "border-line-strong bg-sunken text-ink-2 hover:bg-hover hover:text-ink"
            }`}
          >
            {tpl.label}
          </button>
        );
      })}
    </div>
  );
}
